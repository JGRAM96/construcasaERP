/**
 * Costo real por obra — cálculo dinámico (sin tabla materializada).
 * Fuente: FinancialMovement (ledger) + pagos en Subcontract cuando el ledger aún no refleja subcontratos.
 */

import { prisma } from '../../../core/db/prisma';
import { serializeMoney } from '../../../core/money/serializeMoney';
import type { Decimal } from '@prisma/client/runtime/library';

function money(d: Decimal | number | null | undefined): number {
  return serializeMoney(d as Decimal | number | null | undefined);
}

/**
 * Regla alineada con reportes: si hay movimientos tipo `subcontract`, usarlos;
 * si no, usar la suma de `paidAmount` en subcontratos (obras antiguas / migración).
 */
export function resolveSubcontractCost(ledgerSum: number, paidAmountTableSum: number): number {
  return ledgerSum > 0 ? ledgerSum : paidAmountTableSum;
}

export interface ProjectCostCalculation {
  projectId: string;
  /** Presupuesto base de obra */
  budget: number;
  payrollCost: number;
  materialsCost: number;
  subcontractsCost: number;
  /** Gastos y ajustes en ledger */
  otherCosts: number;
  /** Nómina + materiales + subcontratos (costo directo) */
  directCost: number;
  /** directCost + otherCosts — base para utilidad real */
  totalCost: number;
  incomeAnticipo: number;
  incomeEstimaciones: number;
  /** Suma movimientos tipo `income` (debe coincidir con anticipo + estimaciones si solo esos subtipos existen) */
  totalIncomeLedger: number;
  /** Ingresos por estimaciones − totalCost (anticipo no cuenta como ganancia) */
  profit: number;
  /** Presupuesto − totalCost */
  marginVsBudget: number;
  computedAt: string;
}

/**
 * Calcula el costo real y la utilidad por proyecto.
 * No persiste; siempre refleja el estado actual del ledger.
 */
export async function calculateProjectCost(
  projectId: string,
  organizationId: string
): Promise<ProjectCostCalculation | null> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true, budgetAmount: true },
  });
  if (!project) return null;

  const [movements, incomeBySubtype, subcontractsAgg] = await Promise.all([
    prisma.financialMovement.groupBy({
      by: ['type'],
      where: { projectId, organizationId },
      _sum: { amount: true },
    }),
    prisma.financialMovement.groupBy({
      by: ['subtype'],
      where: { projectId, organizationId, type: 'income' },
      _sum: { amount: true },
    }),
    prisma.subcontract.aggregate({
      where: { projectId, project: { organizationId } },
      _sum: { paidAmount: true },
    }),
  ]);

  let materialsCost = 0;
  let payrollCost = 0;
  let subcontractsCostLedger = 0;
  let otherCosts = 0;
  let totalIncomeLedger = 0;

  for (const row of movements) {
    const sum = money(row._sum?.amount);
    if (row.type === 'material') materialsCost = sum;
    else if (row.type === 'payroll') payrollCost = sum;
    else if (row.type === 'subcontract') subcontractsCostLedger = sum;
    else if (row.type === 'expense' || row.type === 'adjustment') otherCosts += sum;
    else if (row.type === 'income') totalIncomeLedger = sum;
  }

  let anticipo = 0;
  let estimacion = 0;
  for (const row of incomeBySubtype) {
    const sum = money(row._sum?.amount);
    if (row.subtype === 'anticipo') anticipo = sum;
    else if (row.subtype === 'estimacion') estimacion = sum;
  }

  const subcontractsFromTable = money(subcontractsAgg._sum?.paidAmount);
  const subcontractsCost = resolveSubcontractCost(subcontractsCostLedger, subcontractsFromTable);

  const budget = money(project.budgetAmount);
  const directCost = payrollCost + materialsCost + subcontractsCost;
  const totalCost = directCost + otherCosts;
  const profit = estimacion - totalCost;
  const marginVsBudget = budget - totalCost;

  return {
    projectId: project.id,
    budget,
    payrollCost,
    materialsCost,
    subcontractsCost,
    otherCosts,
    directCost,
    totalCost,
    incomeAnticipo: anticipo,
    incomeEstimaciones: estimacion,
    totalIncomeLedger,
    profit,
    marginVsBudget,
    computedAt: new Date().toISOString(),
  };
}
