/**
 * Pagos a proveedor por pedido de materiales (supplier_payments).
 * Tope = max(total compra registrada, suma de facturas order_invoices) cuando aplica.
 */

import type { Prisma } from '@prisma/client';
import { prisma } from '../../core/db/prisma';
import { safeQueryRawAsync } from '../../core/db/rawSqlScope';
import { idempotentTransaction } from '../../core/http/idempotency';
import { Decimal } from '@prisma/client/runtime/library';
import { serializeMoney } from '../../core/money/serializeMoney';
import { parsePositiveMoney } from './moneyInput';

export type SupplierPaymentRow = {
  id: string;
  organizationId: string;
  purchaseOrderId: string;
  supplierId: string;
  amount: number;
  concept: string | null;
  paymentDate: string;
  receiptUrl: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type OrderPaymentSummary = {
  totalPaid: number;
  pendingAmount: number | null;
  /** Tope usado para validar pagos (compra y/o facturas). */
  orderTotal: number | null;
};

function mapPaymentRow(row: {
  id: string;
  organizationId: string;
  purchaseOrderId: string;
  supplierId: string;
  amount: unknown;
  concept: string | null;
  paymentDate: Date;
  receiptUrl: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): SupplierPaymentRow {
  return {
    id: row.id,
    organizationId: row.organizationId,
    purchaseOrderId: row.purchaseOrderId,
    supplierId: row.supplierId,
    amount: serializeMoney(row.amount as Decimal),
    concept: row.concept,
    paymentDate: row.paymentDate.toISOString(),
    receiptUrl: row.receiptUrl,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Tope del pedido para límites de pago: max(compra.totalAmount, sum(facturas)) si hay datos. */
export function computeOrderTotalCeiling(order: {
  purchase: { totalAmount: unknown } | null;
  order_invoices: Array<{ total_amount: unknown }>;
}): Decimal | null {
  let ceiling = new Decimal(0);
  if (order.purchase?.totalAmount != null) {
    const p = new Decimal(order.purchase.totalAmount as Decimal);
    if (p.gt(0)) ceiling = Decimal.max(ceiling, p);
  }
  let invSum = new Decimal(0);
  for (const inv of order.order_invoices ?? []) {
    invSum = invSum.plus(new Decimal(inv.total_amount as Decimal));
  }
  if (invSum.gt(0)) {
    ceiling = Decimal.max(ceiling, invSum);
  }
  return ceiling.gt(0) ? ceiling : null;
}

/**
 * Bloquea el pedido hasta el fin de la transacción. Todo lo que cambie su tope o sus pagos debe
 * tomar este candado ANTES de leer. `false` si no existe en la organización.
 */
export async function lockOrder(
  tx: Prisma.TransactionClient,
  orderId: string,
  organizationId: string
): Promise<boolean> {
  const rows = await safeQueryRawAsync(organizationId, async () => {
    return tx.$queryRaw<{ id: string }[]>`
      SELECT o.id FROM material_orders o
      JOIN projects p ON p.id = o.project_id
      WHERE o.id = ${orderId} AND p.organization_id = ${organizationId}::uuid
      FOR UPDATE OF o`;
  });
  return rows.length === 1;
}

/** Suma de pagos del pedido. Llamar con el pedido bloqueado si se va a decidir algo con ella. */
export async function sumOrderPayments(
  tx: Prisma.TransactionClient,
  orderId: string,
  organizationId: string
): Promise<Decimal> {
  const paid = await tx.supplierPayment.aggregate({
    where: { organizationId, purchaseOrderId: orderId },
    _sum: { amount: true },
  });
  return new Decimal(paid._sum.amount ?? 0);
}

export async function getPaymentSummariesForOrders(
  organizationId: string,
  orderIds: string[],
  db: Prisma.TransactionClient = prisma
): Promise<Map<string, OrderPaymentSummary>> {
  const out = new Map<string, OrderPaymentSummary>();
  if (orderIds.length === 0) return out;

  const grouped = await db.supplierPayment.groupBy({
    by: ['purchaseOrderId'],
    where: {
      organizationId,
      purchaseOrderId: { in: orderIds },
    },
    _sum: { amount: true },
  });
  const paidByOrder = new Map(
    grouped.map((g) => [g.purchaseOrderId, new Decimal(g._sum.amount ?? 0)])
  );

  const orders = await db.materialOrder.findMany({
    where: {
      id: { in: orderIds },
      project: { organizationId },
    },
    select: {
      id: true,
      purchase: { select: { totalAmount: true } },
      order_invoices: { select: { total_amount: true } },
    },
  });

  for (const oid of orderIds) {
    const order = orders.find((o) => o.id === oid);
    const totalPaidDec = paidByOrder.get(oid) ?? new Decimal(0);
    const orderTotalDec = order ? computeOrderTotalCeiling(order) : null;
    const pendingAmountDec =
      orderTotalDec != null
        ? Decimal.max(new Decimal(0), orderTotalDec.minus(totalPaidDec))
        : null;

    out.set(oid, {
      totalPaid: serializeMoney(totalPaidDec),
      pendingAmount:
        pendingAmountDec != null ? serializeMoney(pendingAmountDec) : null,
      orderTotal:
        orderTotalDec != null ? serializeMoney(orderTotalDec) : null,
    });
  }

  return out;
}

export function attachPaymentSummaryToOrder<T extends { id: string }>(
  order: T,
  summaries: Map<string, OrderPaymentSummary>
): T & OrderPaymentSummary {
  const s = summaries.get(order.id) ?? {
    totalPaid: 0,
    pendingAmount: null,
    orderTotal: null,
  };
  return { ...order, ...s };
}

export type CreateSupplierPaymentInput = {
  purchaseOrderId: string;
  supplierId: string;
  amount: number | string;
  concept?: string | null;
  paymentDate: string;
  receiptUrl?: string | null;
  notes?: string | null;
};

/**
 * Crea un pago. Valida org, pedido, proveedor, monto y tope (total pedido − pagos previos).
 * El pedido queda bloqueado mientras se suma y se inserta: los pagos simultáneos pasan de uno en uno.
 */
export async function createSupplierPayment(
  organizationId: string,
  input: CreateSupplierPaymentInput
): Promise<
  | { payment: SupplierPaymentRow }
  | { error: string }
  | null
> {
  const purchaseOrderId = input.purchaseOrderId?.trim();
  const supplierId = input.supplierId?.trim();
  if (!purchaseOrderId || !supplierId) {
    return { error: 'purchaseOrderId y supplierId son requeridos' };
  }

  const amountDec = parsePositiveMoney(input.amount);
  if (!amountDec) {
    return { error: 'amount debe ser un número mayor que 0' };
  }

  const paymentDate = new Date(input.paymentDate);
  if (Number.isNaN(paymentDate.getTime())) {
    return { error: 'paymentDate inválida (use ISO 8601)' };
  }

  const concept =
    input.concept === undefined || input.concept === null
      ? null
      : String(input.concept).trim() || null;
  const receiptUrl =
    input.receiptUrl === undefined || input.receiptUrl === null
      ? null
      : String(input.receiptUrl).trim() || null;
  const notes =
    input.notes === undefined || input.notes === null
      ? null
      : String(input.notes).trim() || null;

  return idempotentTransaction(201, async (tx) => {
    if (!(await lockOrder(tx, purchaseOrderId, organizationId))) return null;

    const order = await tx.materialOrder.findFirst({
      where: {
        id: purchaseOrderId,
        project: { organizationId },
      },
      select: {
        id: true,
        purchase: { select: { totalAmount: true, supplierId: true } },
        order_invoices: { select: { total_amount: true, supplier_id: true } },
      },
    });
    if (!order) return null;

    const ceiling = computeOrderTotalCeiling(order);
    if (ceiling == null) {
      return {
        error: 'El pedido no tiene monto de compra ni facturas registradas; no se pueden registrar pagos hasta definir el total',
      };
    }

    const supplier = await tx.supplier.findFirst({
      where: { id: supplierId, organizationId },
      select: { id: true },
    });
    if (!supplier) {
      return {
        error: 'Proveedor no encontrado en la organización',
      };
    }

    const purchaseSupplierId = order.purchase?.supplierId ?? null;
    const invoiceSupplierIds = new Set(
      (order.order_invoices ?? [])
        .map((inv) => inv.supplier_id)
        .filter((x): x is string => !!x)
    );
    const allowedSupplier =
      purchaseSupplierId == null ||
      purchaseSupplierId === supplierId ||
      invoiceSupplierIds.has(supplierId);
    if (!allowedSupplier) {
      return {
        error: 'El pago debe asociarse al proveedor de la compra o al de alguna factura registrada del pedido',
      };
    }

    const alreadyPaid = await sumOrderPayments(tx, purchaseOrderId, organizationId);
    const remaining = ceiling.minus(alreadyPaid);
    if (amountDec.gt(remaining)) {
      return {
        error: `El monto excede el pendiente (${serializeMoney(remaining)} MXN). Total pedido: ${serializeMoney(ceiling)} MXN, ya pagado: ${serializeMoney(alreadyPaid)} MXN`,
      };
    }

    const created = await tx.supplierPayment.create({
      data: {
        organizationId,
        purchaseOrderId,
        supplierId,
        amount: amountDec,
        concept,
        paymentDate,
        receiptUrl,
        notes,
      },
    });

    return { payment: mapPaymentRow(created) };
  });
}

export async function listSupplierPaymentsForOrder(
  organizationId: string,
  purchaseOrderId: string
): Promise<SupplierPaymentRow[] | null> {
  const order = await prisma.materialOrder.findFirst({
    where: {
      id: purchaseOrderId,
      project: { organizationId },
    },
    select: { id: true },
  });
  if (!order) return null;

  const rows = await prisma.supplierPayment.findMany({
    where: { organizationId, purchaseOrderId },
    orderBy: { paymentDate: 'desc' },
  });
  return rows.map(mapPaymentRow);
}

export async function getSupplierPaymentById(
  organizationId: string,
  id: string
): Promise<SupplierPaymentRow | null> {
  const row = await prisma.supplierPayment.findFirst({
    where: { id, organizationId },
  });
  if (!row) return null;
  return mapPaymentRow(row);
}
