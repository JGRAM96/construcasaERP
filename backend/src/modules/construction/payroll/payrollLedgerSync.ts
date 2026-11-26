/**
 * Ledger de nómina: el movimiento tipo `payroll` refleja `Payroll.totalAmount` (fuente de verdad
 * financiera de la semana). Invariantes: exactamente un movimiento por payrollId; amount alineado.
 */

import type { Prisma } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { formatDateToYMDLocal } from "../../../mappers/payroll.mapper";
import { assertFinancialMovementProjectScope } from "../financialMovementProjectScope";

export class PayrollLedgerInconsistencyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PayrollLedgerInconsistencyError";
  }
}

function amountsEqual(
  a: Decimal | number | string | { toString(): string },
  b: Decimal | number | string | { toString(): string }
): boolean {
  const da = a instanceof Decimal ? a : new Decimal(String(a));
  const db = b instanceof Decimal ? b : new Decimal(String(b));
  return da.equals(db);
}

/**
 * Tras crear o recalcular totales: un solo movimiento y mismo monto que la nómina.
 */
export async function assertPayrollLedgerMatchesInTx(
  tx: Prisma.TransactionClient,
  payrollId: string,
  organizationId: string
): Promise<void> {
  const payroll = await tx.payroll.findFirst({
    where: {
      id: payrollId,
      project: { organizationId },
    },
    select: { totalAmount: true },
  });
  if (!payroll) {
    throw new PayrollLedgerInconsistencyError(
      "Nómina no encontrada para validación contra el ledger"
    );
  }

  const movements = await tx.financialMovement.findMany({
    where: {
      type: "payroll",
      referenceId: payrollId,
      organizationId,
    },
    select: { id: true, amount: true },
  });

  if (movements.length === 0) {
    console.error(
      `[PAYROLL_LEDGER] payrollId=${payrollId} — se esperaba 1 movimiento ledger, hay 0`
    );
    throw new PayrollLedgerInconsistencyError(
      "Falta el movimiento financiero de nómina en el ledger"
    );
  }

  if (movements.length > 1) {
    console.error(
      `[PAYROLL_LEDGER] payrollId=${payrollId} — se esperaba 1 movimiento ledger, hay ${movements.length}`
    );
    throw new PayrollLedgerInconsistencyError(
      "Hay más de un movimiento financiero para esta nómina; corregir datos antes de continuar"
    );
  }

  const m = movements[0];
  if (!amountsEqual(payroll.totalAmount, m.amount)) {
    console.error(
      `[PAYROLL_LEDGER] payrollId=${payrollId} totalAmount=${payroll.totalAmount} ledgerAmount=${m.amount}`
    );
    throw new PayrollLedgerInconsistencyError(
      "El total de la nómina no coincide con el monto en el ledger"
    );
  }
}

/**
 * Actualiza o crea el único movimiento de tipo payroll para esta nómina y valida.
 */
export async function syncPayrollFinancialMovementInTx(
  tx: Prisma.TransactionClient,
  params: {
    payrollId: string;
    projectId: string;
    organizationId: string;
    totalAmount: Decimal;
    weekStart: Date;
    weekEnd: Date;
  }
): Promise<void> {
  const { payrollId, projectId, organizationId, totalAmount, weekStart, weekEnd } =
    params;

  const projectKeys = await assertFinancialMovementProjectScope(
    tx,
    projectId,
    organizationId
  );

  const concept = `Nómina semana ${formatDateToYMDLocal(weekStart)} - ${formatDateToYMDLocal(weekEnd)}`;

  const existing = await tx.financialMovement.findMany({
    where: {
      type: "payroll",
      referenceId: payrollId,
      organizationId: projectKeys.organizationId,
    },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  if (existing.length > 1) {
    console.error(
      `[PAYROLL_LEDGER] payrollId=${payrollId} — duplicados en ledger (${existing.length})`
    );
    throw new PayrollLedgerInconsistencyError(
      "Hay más de un movimiento financiero para esta nómina; corregir datos antes de continuar"
    );
  }

  if (existing.length === 0) {
    await tx.financialMovement.create({
      data: {
        ...projectKeys,
        type: "payroll",
        referenceId: payrollId,
        concept,
        amount: totalAmount,
      },
    });
  } else {
    await tx.financialMovement.updateMany({
      where: {
        id: existing[0].id,
        organizationId: projectKeys.organizationId,
        type: "payroll",
        referenceId: payrollId,
      },
      data: {
        amount: totalAmount,
        concept,
      },
    });
  }

  await assertPayrollLedgerMatchesInTx(tx, payrollId, organizationId);
}
