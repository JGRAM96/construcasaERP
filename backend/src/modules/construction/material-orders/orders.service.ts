/**
 * Material Orders Service
 * Handles database operations for material orders.
 * Orders belong to projects; projects belong to organizations.
 */

import { randomUUID } from 'crypto';
import { prisma } from '../../../core/db/prisma';
import { Decimal } from '@prisma/client/runtime/library';
import type { MaterialOrderStatus, Prisma } from '@prisma/client';
import { ApiError } from '../../../core/http/apiError';
import { ErrorCodes } from '../../../core/http/errorCodes';
import { idempotentTransaction } from '../../../core/http/idempotency';
import { serializeMoney } from '../../../core/money/serializeMoney';
import { financialMovementKeysFromProject } from '../financialMovementProjectScope';
import {
  getPaymentSummariesForOrders,
  attachPaymentSummaryToOrder,
  computeOrderTotalCeiling,
  lockOrder,
  sumOrderPayments,
  type OrderPaymentSummary,
} from '../../suppliers/supplierPayments.service';
import { parsePositiveMoney } from '../../suppliers/moneyInput';
import type { UploadedFile } from '../../suppliers/uploadedFile';

function mapOrderItemForApi(item: { quantity: unknown } & Record<string, unknown>) {
  return {
    ...item,
    quantity: serializeMoney(item.quantity as Decimal | number | null),
  };
}

function mapPurchaseForApi(purchase: { totalAmount: unknown } | null | undefined) {
  if (purchase == null) return purchase;
  return {
    ...purchase,
    totalAmount: serializeMoney(purchase.totalAmount as Decimal | number | null),
  };
}

function mapMaterialOrderRow(order: {
  id: string;
  items?: Array<{ quantity: unknown } & Record<string, unknown>>;
  purchase?: { totalAmount: unknown } | null;
  order_invoices?: OrderInvoiceDbRow[];
} | null) {
  if (!order) return null;
  const { order_invoices, ...rest } = order;
  return {
    ...rest,
    items: order.items?.map((i) => mapOrderItemForApi(i)),
    purchase: mapPurchaseForApi(order.purchase),
    orderInvoices: mapInvoicesForApi(order_invoices),
  };
}

async function withPaymentSummary<T extends { id: string }>(
  organizationId: string,
  order: T | null,
  db?: Prisma.TransactionClient
): Promise<(T & OrderPaymentSummary) | null> {
  if (!order) return null;
  const summaries = await getPaymentSummariesForOrders(organizationId, [order.id], db);
  return attachPaymentSummaryToOrder(order, summaries);
}

async function withPaymentSummariesForList<T extends { id: string }>(
  organizationId: string,
  orders: T[]
): Promise<Array<T & OrderPaymentSummary>> {
  if (orders.length === 0) return [];
  const summaries = await getPaymentSummariesForOrders(
    organizationId,
    orders.map((o) => o.id)
  );
  return orders.map((o) => attachPaymentSummaryToOrder(o, summaries));
}

export interface CreateOrderItemInput {
  materialName: string;
  unit: string;
  quantity: number | string;
  note?: string;
}

export interface CreateOrderInput {
  materialName: string;
  unit: string;
  quantity: number | string;
  note?: string;
}

export interface CreateOrderMultiInput {
  items: CreateOrderItemInput[];
  notes?: string;
}

export interface AddInvoiceInput {
  /** Proveedor del catálogo (obligatorio) */
  supplierId: string;
  totalAmount: number | string;
  /** Archivo subido en esta misma petición. */
  file: UploadedFile | null;
}

const VALID_STATUSES: MaterialOrderStatus[] = [
  'pending',
  'approved',
  'purchased',
  'invoiced',
];

/**
 * PATCH `updateOrderStatus`: el estado es informativo; cualquier cambio entre
 * pending / approved / invoiced está permitido. `purchased` solo vía `registerPurchase`.
 */
export function isValidMaterialOrderPatchTransition(
  from: MaterialOrderStatus,
  to: MaterialOrderStatus
): boolean {
  if (from === to) return true;
  if (to === 'purchased') return false;
  return VALID_STATUSES.includes(to);
}

const PURCHASE_API_SELECT = {
  id: true,
  totalAmount: true,
  invoiceUrl: true,
  createdAt: true,
  supplierId: true,
  supplier: { select: { id: true, name: true } },
} as const;

const ORDER_INVOICES_SELECT = {
  id: true,
  supplier: true,
  supplier_id: true,
  total_amount: true,
  invoice_file_url: true,
  created_at: true,
  invoiceSupplier: { select: { id: true, name: true } },
} as const;

type OrderInvoiceDbRow = {
  id: string;
  supplier: string;
  supplier_id: string | null;
  total_amount: unknown;
  invoice_file_url: string | null;
  created_at: Date;
  invoiceSupplier: { id: string; name: string } | null;
};

function mapInvoicesForApi(invoices: OrderInvoiceDbRow[] | undefined) {
  if (!invoices?.length) return [];
  return invoices.map((inv) => ({
    id: inv.id,
    supplierName: inv.invoiceSupplier?.name ?? inv.supplier,
    supplierId: inv.supplier_id,
    totalAmount: serializeMoney(inv.total_amount as Decimal),
    invoiceFileUrl: inv.invoice_file_url,
    createdAt: inv.created_at.toISOString(),
  }));
}

const ORDER_STATUS_RESULT_SELECT = {
  id: true,
  status: true,
  notes: true,
  createdAt: true,
  purchase: {
    select: PURCHASE_API_SELECT,
  },
  order_invoices: {
    orderBy: { created_at: 'asc' as const },
    select: ORDER_INVOICES_SELECT,
  },
} as const;

/** Listado y detalle de pedido (incluye facturas). */
const ORDER_DETAIL_SELECT = {
  id: true,
  notes: true,
  status: true,
  createdAt: true,
  projectId: true,
  project: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true, email: true } },
  items: {
    select: {
      id: true,
      materialName: true,
      unit: true,
      quantity: true,
      note: true,
    },
  },
  purchase: { select: PURCHASE_API_SELECT },
  order_invoices: {
    orderBy: { created_at: 'asc' as const },
    select: ORDER_INVOICES_SELECT,
  },
} as const;

/**
 * Verifies the project exists and belongs to the organization.
 */
export async function verifyProjectAccess(
  projectId: string,
  organizationId: string
): Promise<boolean> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true },
  });
  return !!project;
}

/**
 * Lists all material orders for a project.
 */
export async function listOrdersForProject(
  projectId: string,
  organizationId: string
) {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  const rows = await prisma.materialOrder.findMany({
    where: { projectId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      notes: true,
      status: true,
      createdAt: true,
      projectId: true,
      project: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      items: {
        select: {
          id: true,
          materialName: true,
          unit: true,
          quantity: true,
          note: true,
        },
      },
      purchase: {
        select: PURCHASE_API_SELECT,
      },
      order_invoices: {
        orderBy: { created_at: 'asc' },
        select: ORDER_INVOICES_SELECT,
      },
    },
  });
  const mapped = rows.map((o) => mapMaterialOrderRow(o)!);
  return withPaymentSummariesForList(organizationId, mapped);
}

/**
 * Gets a single order by ID with full details (project, createdBy, items, purchase).
 */
export async function getOrderById(orderId: string, organizationId: string) {
  const row = await prisma.materialOrder.findFirst({
    where: {
      id: orderId,
      project: { organizationId },
    },
    select: ORDER_DETAIL_SELECT,
  });
  const mapped = mapMaterialOrderRow(row);
  return withPaymentSummary(organizationId, mapped);
}

/**
 * Creates a new material order (single-item legacy).
 */
export async function createOrder(
  projectId: string,
  userId: string,
  organizationId: string,
  input: CreateOrderInput
) {
  return createOrderMulti(projectId, userId, organizationId, {
    items: [
      {
        materialName: input.materialName,
        unit: input.unit,
        quantity: input.quantity,
        note: input.note,
      },
    ],
    notes: input.note ?? undefined,
  });
}

/**
 * Creates a new material order with multiple items.
 */
export async function createOrderMulti(
  projectId: string,
  userId: string,
  organizationId: string,
  input: CreateOrderMultiInput
) {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  if (!input.items || input.items.length === 0) {
    return null;
  }

  const validItems = input.items
    .filter((i) => (i.materialName?.trim() ?? '') && (i.unit?.trim() ?? ''))
    .map((i) => {
      const qty = new Decimal(
        typeof i.quantity === 'string' ? parseFloat(i.quantity) || 0 : i.quantity
      );
      return {
        materialName: i.materialName.trim(),
        unit: i.unit.trim(),
        quantity: qty,
        note: i.note?.trim() ?? null,
      };
    });

  if (validItems.length === 0) return null;

  return idempotentTransaction(201, async (tx) => {
    const created = await tx.materialOrder.create({
      data: {
        projectId,
        createdById: userId,
        notes: input.notes?.trim() ?? null,
        items: { create: validItems },
      },
      select: ORDER_DETAIL_SELECT,
    });
    return withPaymentSummary(organizationId, mapMaterialOrderRow(created), tx);
  });
}

/**
 * Gets an order by ID and verifies it belongs to a project in the user's org.
 */
async function getOrderWithProjectAccess(
  orderId: string,
  organizationId: string,
  db: Prisma.TransactionClient = prisma
) {
  return db.materialOrder.findFirst({
    where: {
      id: orderId,
      project: { organizationId },
    },
    include: {
      project: { select: { id: true, organizationId: true } },
      purchase: { select: { id: true, invoiceUrl: true } },
      order_invoices: { select: { total_amount: true } },
    },
  });
}

async function resolveSupplierIdForOrg(
  organizationId: string,
  supplierId: string | null | undefined
): Promise<{ id: string } | null | { error: string }> {
  const trimmed = supplierId?.trim() ?? '';
  if (!trimmed) return null;
  const row = await prisma.supplier.findFirst({
    where: { id: trimmed, organizationId },
    select: { id: true },
  });
  if (!row) return { error: 'Proveedor no encontrado en esta organización' };
  return row;
}

export interface RegisterPurchaseInput {
  totalAmount: number | string;
  /** Archivo subido en esta misma petición. */
  file: UploadedFile | null;
  /** Ruta enviada por el cliente: solo se acepta si es la que ya tiene guardada esta compra. */
  keepInvoiceUrl?: string | null;
  /** `undefined` = no tocar; `null` o vacío = sin proveedor. */
  supplierId?: string | null;
}

/**
 * Registers or updates a purchase for an order.
 * Create: cuando aún no hay compra registrada (cualquier estado del pedido).
 * Update: cuando ya existe `MaterialPurchase` (editar compra). Sin archivo nuevo conserva la factura guardada.
 * RBAC: requires canApprove on orders (compras or admin).
 */
export async function registerPurchase(
  orderId: string,
  organizationId: string,
  input: RegisterPurchaseInput
) {
  const amount = parsePositiveMoney(input.totalAmount);
  if (!amount) {
    return { error: 'totalAmount debe ser un número mayor que 0' };
  }

  let supplierId = input.supplierId;
  if (supplierId !== undefined) {
    const resolved = await resolveSupplierIdForOrg(organizationId, supplierId);
    if (resolved && 'error' in resolved) return { error: resolved.error };
    supplierId = resolved?.id ?? null;
  }

  return idempotentTransaction(200, async (tx) => {
    if (!(await lockOrder(tx, orderId, organizationId))) return null;
    const order = await getOrderWithProjectAccess(orderId, organizationId, tx);
    if (!order) return null;

    const savedInvoiceUrl = order.purchase?.invoiceUrl ?? null;
    const keepInvoiceUrl = input.keepInvoiceUrl?.trim() || null;
    if (!input.file && keepInvoiceUrl && keepInvoiceUrl !== savedInvoiceUrl) {
      return { error: 'La factura indicada no es la guardada en este pedido. Sube el archivo PDF.' };
    }
    const data = {
      totalAmount: amount,
      invoiceUrl: input.file?.url ?? savedInvoiceUrl,
      supplierId,
    };

    if (order.purchase) {
      const ceiling = computeOrderTotalCeiling({ ...order, purchase: { totalAmount: amount } });
      const paidSum = await sumOrderPayments(tx, orderId, organizationId);
      if (ceiling != null && paidSum.gt(ceiling)) {
        return {
          error: `La suma de pagos registrados (${serializeMoney(paidSum)} MXN) supera el total del pedido tras este cambio (${serializeMoney(ceiling)} MXN).`,
        };
      }
      await tx.materialPurchase.update({ where: { orderId }, data });
      await tx.financialMovement.updateMany({
        where: { referenceId: orderId, type: 'material', organizationId },
        data: { amount },
      });
    } else {
      await tx.materialPurchase.create({ data: { orderId, ...data } });
      await tx.materialOrder.update({ where: { id: orderId }, data: { status: 'purchased' } });
      await tx.financialMovement.create({
        data: {
          ...financialMovementKeysFromProject(order.project),
          type: 'material',
          referenceId: orderId,
          concept: 'Compra materiales pedido',
          amount,
        },
      });
    }

    const updated = await tx.materialOrder.findFirst({
      where: { id: orderId, project: { organizationId } },
      select: ORDER_STATUS_RESULT_SELECT,
    });
    return withPaymentSummary(organizationId, mapMaterialOrderRow(updated), tx);
  });
}

/**
 * Actualiza el estado del pedido (informativo). `purchased` debe usarse vía
 * `registerPurchase` con monto y factura.
 */
export async function updateOrderStatus(
  orderId: string,
  organizationId: string,
  status: MaterialOrderStatus
) {
  if (!VALID_STATUSES.includes(status)) {
    return { error: 'Invalid status' };
  }

  if (status === 'purchased') {
    return {
      error:
        'Use registerPurchase with totalAmount and invoiceUrl for purchased status',
    };
  }

  const order = await getOrderWithProjectAccess(orderId, organizationId);
  if (!order) return null;

  const current = order.status as MaterialOrderStatus;

  if (current === status) {
    const unchanged = await prisma.materialOrder.findFirst({
      where: {
        id: orderId,
        project: { organizationId },
      },
      select: ORDER_STATUS_RESULT_SELECT,
    });
    return withPaymentSummary(organizationId, mapMaterialOrderRow(unchanged));
  }

  if (!isValidMaterialOrderPatchTransition(current, status)) {
    return {
      error: `Transición no permitida (${current} → ${status}).`,
    };
  }

  const up = await prisma.materialOrder.updateMany({
    where: {
      id: orderId,
      project: { organizationId },
    },
    data: { status },
  });
  if (up.count !== 1) {
    return null;
  }
  const updated = await prisma.materialOrder.findFirst({
    where: {
      id: orderId,
      project: { organizationId },
    },
    select: ORDER_STATUS_RESULT_SELECT,
  });
  return withPaymentSummary(organizationId, mapMaterialOrderRow(updated));
}

/**
 * Deletes an order. Validates it belongs to the organization.
 * Prevents delete if status is 'approved', 'purchased', or 'invoiced'.
 */
export async function deleteOrder(orderId: string, organizationId: string) {
  return prisma.$transaction(async (tx) => {
    if (!(await lockOrder(tx, orderId, organizationId))) return null;
    const order = await getOrderWithProjectAccess(orderId, organizationId, tx);
    if (!order) return null;

    if (order.status === 'approved' || order.status === 'purchased' || order.status === 'invoiced') {
      return {
        error: 'No se puede eliminar un pedido aprobado, comprado o facturado',
      };
    }
    if ((await sumOrderPayments(tx, orderId, organizationId)).gt(0)) {
      return { error: 'No se puede eliminar un pedido con pagos registrados' };
    }

    await tx.financialMovement.deleteMany({
      where: {
        referenceId: orderId,
        type: 'material',
        organizationId,
      },
    });
    await tx.materialOrder.deleteMany({
      where: {
        id: orderId,
        project: { organizationId },
      },
    });
    return { deleted: true };
  });
}

/**
 * Añade una factura (`order_invoices`) sin borrar las anteriores.
 * Requiere compra registrada (`MaterialPurchase`). Si el estado no es aún `invoiced`, pasa a `invoiced`.
 * Rellena `purchase.invoiceUrl` si aún está vacío. El mismo archivo no entra dos veces al pedido (409).
 */
export async function addOrderInvoice(
  orderId: string,
  organizationId: string,
  input: AddInvoiceInput
) {
  const supplierId = input.supplierId?.trim() ?? '';
  if (!supplierId) {
    return { error: 'supplierId es requerido' };
  }

  const amount = parsePositiveMoney(input.totalAmount);
  if (!amount) {
    return { error: 'totalAmount debe ser un número mayor que 0' };
  }

  const supplier = await prisma.supplier.findFirst({
    where: { id: supplierId, organizationId },
    select: { id: true, name: true },
  });
  if (!supplier) {
    return { error: 'Proveedor no encontrado en la organización' };
  }

  return idempotentTransaction(201, async (tx) => {
    if (!(await lockOrder(tx, orderId, organizationId))) return null;
    const order = await getOrderWithProjectAccess(orderId, organizationId, tx);
    if (!order) return null;

    if (!order.purchase) {
      return {
        error:
          'Registre primero la compra del pedido antes de añadir facturas en order_invoices',
      };
    }

    if (input.file) {
      const repeated = await tx.order_invoices.findFirst({
        where: { order_id: orderId, file_sha256: input.file.sha256 },
        select: { total_amount: true, created_at: true },
      });
      if (repeated) {
        const date = repeated.created_at.toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City' });
        throw new ApiError(
          409,
          ErrorCodes.CONFLICT,
          `Este mismo archivo ya está registrado como factura de este pedido (${date}, $${repeated.total_amount.toFixed(2)}). No se agregó otra vez.`
        );
      }
    }

    await tx.order_invoices.create({
      data: {
        id: randomUUID(),
        order_id: orderId,
        supplier: supplier.name,
        supplier_id: supplierId,
        total_amount: amount,
        invoice_file_url: input.file?.url ?? null,
        file_sha256: input.file?.sha256 ?? null,
      },
    });
    if (input.file && !order.purchase.invoiceUrl) {
      await tx.materialPurchase.update({
        where: { orderId },
        data: { invoiceUrl: input.file.url },
      });
    }

    const updated = await tx.materialOrder.update({
      where: { id: orderId },
      data: { status: 'invoiced' },
      select: ORDER_DETAIL_SELECT,
    });
    return withPaymentSummary(organizationId, mapMaterialOrderRow(updated), tx);
  });
}
