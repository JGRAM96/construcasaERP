/**
 * Material Orders Service
 * Handles database operations for material orders.
 * Orders belong to projects; projects belong to organizations.
 */

import { randomUUID } from 'crypto';
import { prisma } from '../../../core/db/prisma';
import { Decimal } from '@prisma/client/runtime/library';
import { MaterialOrderStatus } from '@prisma/client';
import { serializeMoney } from '../../../core/money/serializeMoney';
import { financialMovementKeysFromProject } from '../financialMovementProjectScope';
import {
  getPaymentSummariesForOrders,
  attachPaymentSummaryToOrder,
  computeOrderTotalCeiling,
  type OrderPaymentSummary,
} from '../../suppliers/supplierPayments.service';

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
  order: T | null
): Promise<(T & OrderPaymentSummary) | null> {
  if (!order) return null;
  const summaries = await getPaymentSummariesForOrders(organizationId, [
    order.id,
  ]);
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
  invoiceFileUrl?: string | null;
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

  const order = await prisma.materialOrder.create({
    data: {
      projectId,
      createdById: userId,
      notes: input.notes?.trim() ?? null,
    },
  });

  await prisma.materialOrderItem.createMany({
    data: validItems.map((i) => ({
      orderId: order.id,
      materialName: i.materialName,
      unit: i.unit,
      quantity: i.quantity,
      note: i.note,
    })),
  });

  const created = await prisma.materialOrder.findFirst({
    where: {
      id: order.id,
      project: { organizationId },
    },
    select: ORDER_DETAIL_SELECT,
  });
  const mappedNew = mapMaterialOrderRow(created);
  return withPaymentSummary(organizationId, mappedNew);
}

/**
 * Gets an order by ID and verifies it belongs to a project in the user's org.
 */
async function getOrderWithProjectAccess(
  orderId: string,
  organizationId: string
) {
  return prisma.materialOrder.findFirst({
    where: {
      id: orderId,
      project: { organizationId },
    },
    include: {
      project: { select: { id: true, organizationId: true } },
      purchase: { select: { id: true, totalAmount: true, supplierId: true } },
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

/**
 * Registers or updates a purchase for an order.
 * Create: cuando aún no hay compra registrada (cualquier estado del pedido).
 * Update: cuando ya existe `MaterialPurchase` (editar compra).
 * RBAC: requires canApprove on orders (compras or admin).
 */
export async function registerPurchase(
  orderId: string,
  organizationId: string,
  totalAmount: number | string,
  invoiceUrl: string | null,
  supplierId?: string | null | undefined
) {
  const order = await getOrderWithProjectAccess(orderId, organizationId);
  if (!order) return null;

  const amount = new Decimal(
    typeof totalAmount === 'string' ? parseFloat(totalAmount) || 0 : totalAmount
  );
  if (amount.lte(0)) {
    return { error: 'totalAmount must be greater than 0' };
  }

  const invoiceUrlTrimmed = invoiceUrl?.trim() || null;

  /** Si `supplierId` viene en el body, actualiza; si se omite en PATCH, no tocar columna. */
  let supplierUpdatePayload: { supplierId?: string | null } = {};
  let supplierFkForCreate: string | null = null;
  if (supplierId !== undefined) {
    if (supplierId === null || (typeof supplierId === 'string' && supplierId.trim() === '')) {
      supplierUpdatePayload = { supplierId: null };
      supplierFkForCreate = null;
    } else {
      const supplierResolved = await resolveSupplierIdForOrg(organizationId, supplierId);
      if (supplierResolved && 'error' in supplierResolved) {
        return { error: supplierResolved.error };
      }
      const fk = (supplierResolved as { id: string }).id;
      supplierUpdatePayload = { supplierId: fk };
      supplierFkForCreate = fk;
    }
  }

  if (order.purchase) {
    try {
      const mapped = await prisma.$transaction(async (tx) => {
        const purchaseUp = await tx.materialPurchase.updateMany({
          where: {
            orderId,
            order: { project: { organizationId } },
          },
          data: {
            totalAmount: amount,
            invoiceUrl: invoiceUrlTrimmed,
            ...supplierUpdatePayload,
          },
        });
        if (purchaseUp.count === 0) {
          return null;
        }

        const ceilingFresh = await tx.materialOrder.findFirst({
          where: { id: orderId, project: { organizationId } },
          select: {
            purchase: { select: { totalAmount: true } },
            order_invoices: { select: { total_amount: true } },
          },
        });
        if (ceilingFresh) {
          const ceiling = computeOrderTotalCeiling(ceilingFresh);
          const paidAgg = await tx.supplierPayment.aggregate({
            where: { organizationId, purchaseOrderId: orderId },
            _sum: { amount: true },
          });
          const paidSum = new Decimal(paidAgg._sum.amount ?? 0);
          if (ceiling != null && paidSum.gt(ceiling)) {
            throw new Error(
              `PAYMENTS_EXCEED_ORDER_TOTAL:La suma de pagos registrados (${serializeMoney(
                paidSum
              )} MXN) supera el total del pedido tras este cambio (${serializeMoney(
                ceiling
              )} MXN).`
            );
          }
        }

        await tx.financialMovement.updateMany({
          where: {
            referenceId: orderId,
            type: 'material',
            organizationId,
          },
          data: { amount },
        });
        const updated = await tx.materialOrder.findFirst({
          where: {
            id: orderId,
            project: { organizationId },
          },
          select: {
            id: true,
            status: true,
            notes: true,
            createdAt: true,
            purchase: {
              select: PURCHASE_API_SELECT,
            },
            order_invoices: {
              orderBy: { created_at: 'asc' },
              select: ORDER_INVOICES_SELECT,
            },
          },
        });
        return mapMaterialOrderRow(updated);
      });
      if (!mapped) return null;
      return withPaymentSummary(organizationId, mapped);
    } catch (e) {
      if (
        e instanceof Error &&
        e.message.startsWith('PAYMENTS_EXCEED_ORDER_TOTAL:')
      ) {
        return {
          error: e.message.replace(/^PAYMENTS_EXCEED_ORDER_TOTAL:/, ''),
        };
      }
      throw e;
    }
  }

  const mappedCreate = await prisma.$transaction(async (tx) => {
    await tx.materialPurchase.create({
      data: {
        orderId,
        totalAmount: amount,
        invoiceUrl: invoiceUrlTrimmed,
        supplierId: supplierFkForCreate,
      },
    });

    const statusUp = await tx.materialOrder.updateMany({
      where: {
        id: orderId,
        project: { organizationId },
      },
      data: { status: 'purchased' },
    });
    if (statusUp.count !== 1) {
      throw new Error('No se pudo actualizar el pedido; reintenta o verifica permisos.');
    }

    await tx.financialMovement.create({
      data: {
        ...financialMovementKeysFromProject(order.project),
        type: 'material',
        referenceId: orderId,
        concept: 'Compra materiales pedido',
        amount: amount,
      },
    });

    const updated = await tx.materialOrder.findFirst({
      where: {
        id: orderId,
        project: { organizationId },
      },
      select: {
        id: true,
        status: true,
        notes: true,
        createdAt: true,
        purchase: {
          select: PURCHASE_API_SELECT,
        },
        order_invoices: {
          orderBy: { created_at: 'asc' },
          select: ORDER_INVOICES_SELECT,
        },
      },
    });
    return mapMaterialOrderRow(updated);
  });
  return withPaymentSummary(organizationId, mappedCreate);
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
  const order = await getOrderWithProjectAccess(orderId, organizationId);
  if (!order) return null;

  if (order.status === 'approved' || order.status === 'purchased' || order.status === 'invoiced') {
    return {
      error: 'No se puede eliminar un pedido aprobado, comprado o facturado',
    };
  }

  await prisma.$transaction(async (tx) => {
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
  });

  return { deleted: true };
}

/**
 * Añade una factura (`order_invoices`) sin borrar las anteriores.
 * Requiere compra registrada (`MaterialPurchase`). Si el estado no es aún `invoiced`, pasa a `invoiced`.
 * Opcionalmente rellena `purchase.invoiceUrl` si aún vacío y hay URL en la factura.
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

  const amount = new Decimal(
    typeof input.totalAmount === 'string'
      ? parseFloat(input.totalAmount) || 0
      : input.totalAmount
  );
  if (amount.lte(0) || !amount.isFinite()) {
    return { error: 'totalAmount debe ser mayor que 0' };
  }

  const supplier = await prisma.supplier.findFirst({
    where: { id: supplierId, organizationId },
    select: { id: true, name: true },
  });
  if (!supplier) {
    return { error: 'Proveedor no encontrado en la organización' };
  }

  const order = await getOrderWithProjectAccess(orderId, organizationId);
  if (!order) return null;

  if (!order.purchase) {
    return {
      error:
        'Registre primero la compra del pedido antes de añadir facturas en order_invoices',
    };
  }

  const currentStatus = order.status as MaterialOrderStatus;

  const invoiceUrl = input.invoiceFileUrl?.trim() ?? null;

  const mappedInv = await prisma.$transaction(async (tx) => {
    await tx.order_invoices.create({
      data: {
        id: randomUUID(),
        order_id: orderId,
        supplier: supplier.name,
        supplier_id: supplierId,
        total_amount: amount,
        invoice_file_url: invoiceUrl,
      },
    });

    if (invoiceUrl) {
      const existing = await tx.materialPurchase.findFirst({
        where: { orderId },
        select: { invoiceUrl: true },
      });
      if (!existing?.invoiceUrl) {
        await tx.materialPurchase.updateMany({
          where: {
            orderId,
            order: { project: { organizationId } },
          },
          data: { invoiceUrl },
        });
      }
    }

    if (currentStatus !== 'invoiced') {
      const invUp = await tx.materialOrder.updateMany({
        where: {
          id: orderId,
          project: { organizationId },
        },
        data: { status: 'invoiced' },
      });
      if (invUp.count !== 1) {
        throw new Error('No se pudo actualizar el estado del pedido.');
      }
    }

    const inv = await tx.materialOrder.findFirst({
      where: {
        id: orderId,
        project: { organizationId },
      },
      select: ORDER_DETAIL_SELECT,
    });
    return mapMaterialOrderRow(inv);
  });
  return withPaymentSummary(organizationId, mappedInv);
}
