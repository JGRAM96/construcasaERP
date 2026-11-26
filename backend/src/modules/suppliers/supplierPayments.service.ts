/**
 * Pagos a proveedor por pedido de materiales (supplier_payments).
 * Tope = max(total compra registrada, suma de facturas order_invoices) cuando aplica.
 */

import { Prisma } from '@prisma/client';
import { prisma } from '../../core/db/prisma';
import { Decimal } from '@prisma/client/runtime/library';
import { serializeMoney } from '../../core/money/serializeMoney';
import { logAppWarn } from '../../core/logging/logger';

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

function isLikelyMissingSupplierPaymentsTable(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2021') return true;
  }
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (!msg.includes('does not exist')) return false;
  return (
    msg.includes('supplier_payment') ||
    msg.includes('supplier_payments') ||
    (msg.includes('relation') && msg.includes('public.'))
  );
}

export async function getPaymentSummariesForOrders(
  organizationId: string,
  orderIds: string[]
): Promise<Map<string, OrderPaymentSummary>> {
  const out = new Map<string, OrderPaymentSummary>();
  if (orderIds.length === 0) return out;

  let paidByOrder = new Map<string, Decimal>();
  try {
    const grouped = await prisma.supplierPayment.groupBy({
      by: ['purchaseOrderId'],
      where: {
        organizationId,
        purchaseOrderId: { in: orderIds },
      },
      _sum: { amount: true },
    });
    paidByOrder = new Map(
      grouped.map((g) => [
        g.purchaseOrderId,
        new Decimal(g._sum.amount ?? 0),
      ])
    );
  } catch (err) {
    const missingTable = isLikelyMissingSupplierPaymentsTable(err);
    const message = err instanceof Error ? err.message : String(err);
    logAppWarn(
      'supplierPayments.getPaymentSummariesForOrders',
      missingTable
        ? 'Tabla supplier_payments ausente o no migrada; se asume totalPaid=0 y pending=orderTotal'
        : 'groupBy de supplier_payments falló; se asume totalPaid=0 y pending=orderTotal para no romper el endpoint',
      {
        missingTable,
        prismaCode:
          err instanceof Prisma.PrismaClientKnownRequestError
            ? err.code
            : undefined,
        messagePreview: message.slice(0, 200),
      }
    );
    paidByOrder = new Map();
  }

  const orders = await prisma.materialOrder.findMany({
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
 * Transacción: evita condiciones de carrera al sumar pagos concurrentes.
 */
export async function createSupplierPayment(
  organizationId: string,
  input: CreateSupplierPaymentInput
): Promise<
  | SupplierPaymentRow
  | { error: string }
  | null
> {
  const purchaseOrderId = input.purchaseOrderId?.trim();
  const supplierId = input.supplierId?.trim();
  if (!purchaseOrderId || !supplierId) {
    return { error: 'purchaseOrderId y supplierId son requeridos' };
  }

  const amountDec = new Decimal(
    typeof input.amount === 'string'
      ? parseFloat(input.amount) || 0
      : input.amount
  );
  if (amountDec.lte(0) || !amountDec.isFinite()) {
    return { error: 'amount debe ser mayor que 0' };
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

  type TxResult =
    | { _tag: 'not_found' }
    | { _tag: 'error'; message: string }
    | { _tag: 'ok'; row: SupplierPaymentRow };

  const txResult = await prisma.$transaction(async (tx) => {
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
    if (!order) {
      return { _tag: 'not_found' } as TxResult;
    }

    const ceiling = computeOrderTotalCeiling(order);
    if (ceiling == null) {
      return {
        _tag: 'error',
        message:
          'El pedido no tiene monto de compra ni facturas registradas; no se pueden registrar pagos hasta definir el total',
      } as TxResult;
    }

    const supplier = await tx.supplier.findFirst({
      where: { id: supplierId, organizationId },
      select: { id: true },
    });
    if (!supplier) {
      return {
        _tag: 'error',
        message: 'Proveedor no encontrado en la organización',
      } as TxResult;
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
        _tag: 'error',
        message:
          'El pago debe asociarse al proveedor de la compra o al de alguna factura registrada del pedido',
      } as TxResult;
    }

    const paidAgg = await tx.supplierPayment.aggregate({
      where: { organizationId, purchaseOrderId },
      _sum: { amount: true },
    });
    const alreadyPaid = new Decimal(paidAgg._sum.amount ?? 0);
    const remaining = ceiling.minus(alreadyPaid);
    if (amountDec.gt(remaining)) {
      return {
        _tag: 'error',
        message: `El monto excede el pendiente (${serializeMoney(remaining)} MXN). Total pedido: ${serializeMoney(ceiling)} MXN, ya pagado: ${serializeMoney(alreadyPaid)} MXN`,
      } as TxResult;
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

    return { _tag: 'ok', row: mapPaymentRow(created) } as TxResult;
  });

  if (txResult._tag === 'not_found') return null;
  if (txResult._tag === 'error') return { error: txResult.message };
  return txResult.row;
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
