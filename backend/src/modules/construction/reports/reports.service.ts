/**
 * Reports Service
 * Financial summaries and aggregates for construction projects.
 */

import { prisma } from '../../../core/db/prisma';
import { Decimal } from '@prisma/client/runtime/library';
import { serializeMoney } from '../../../core/money/serializeMoney';
import {
  normalizeWeekStartInput,
  getPayrollWeekRange,
  formatDateToYMDLocal,
} from '../../../mappers/payroll.mapper';
import { getPaymentSummariesForOrders } from '../../suppliers/supplierPayments.service';
import {
  calculateProjectCost,
  resolveSubcontractCost,
} from '../projects/projectCost.service';

function toNumber(d: Decimal | null | undefined): number {
  if (d == null) return 0;
  return typeof d === 'object' && 'toNumber' in d
    ? (d as Decimal).toNumber()
    : Number(d);
}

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

export interface FinancialSummary {
  budget: number;
  materialsCost: number;
  laborCost: number;
  subcontractsCost: number;
  otherCosts: number;
  totalCost: number;
  marginEstimated: number;
  income: number;
  incomeBreakdown: {
    anticipo: number;
    estimacion: number;
  };
  costBreakdown: {
    materials: number;
    labor: number;
    subcontracts: number;
    other: number;
  };
  profit: number;
}

/**
 * Calculates the financial summary for a project.
 * Aggregates FinancialMovement by type (payroll, material, subcontract, expense, adjustment).
 */
export async function getFinancialSummary(
  projectId: string,
  organizationId: string
): Promise<FinancialSummary | null> {
  const calc = await calculateProjectCost(projectId, organizationId);
  if (!calc) return null;

  const {
    budget,
    materialsCost,
    payrollCost,
    subcontractsCost,
    otherCosts,
    totalCost,
    marginVsBudget,
    totalIncomeLedger,
    incomeAnticipo,
    incomeEstimaciones,
    profit,
  } = calc;

  return {
    budget,
    materialsCost,
    laborCost: payrollCost,
    subcontractsCost,
    otherCosts,
    totalCost,
    marginEstimated: marginVsBudget,
    income: Number(totalIncomeLedger),
    incomeBreakdown: {
      anticipo: Number(incomeAnticipo),
      estimacion: Number(incomeEstimaciones),
    },
    costBreakdown: {
      materials: Number(materialsCost),
      labor: Number(payrollCost),
      subcontracts: Number(subcontractsCost),
      other: Number(otherCosts),
    },
    profit: Number(profit),
  };
}

/** Fila por obra para el dashboard organizacional */
export interface OrganizationFinancialProjectRow {
  projectId: string;
  projectName: string;
  budget: number;
  payrollCost: number;
  materialsCost: number;
  subcontractsCost: number;
  otherCosts: number;
  totalCost: number;
  /** Presupuesto - costo real */
  varianceVsBudget: number;
  /** Ingresos registrados por estimaciones (cobros) */
  incomeEstimaciones: number;
  /** estimaciones - totalCost */
  profit: number;
}

/** Resumen financiero de toda la organización (suma de obras) */
export interface OrganizationFinancialDashboard {
  generatedAt: string;
  projectCount: number;
  totals: {
    budget: number;
    payrollCost: number;
    materialsCost: number;
    subcontractsCost: number;
    otherCosts: number;
    totalCost: number;
    /** Suma (presupuesto obra - costo obra) — indicador agregado */
    varianceVsBudget: number;
    incomeAnticipo: number;
    incomeEstimaciones: number;
    profit: number;
    /** totalCost / budget * 100 si budget > 0 */
    budgetUtilizationPercent: number | null;
  };
  projects: OrganizationFinancialProjectRow[];
}

type PerProjectMoveAgg = {
  material: number;
  payroll: number;
  subcontract: number;
  expense: number;
  adjustment: number;
  income: number;
};

/**
 * Agrega costos e ingresos de todas las obras de la organización.
 * Replica la lógica de subcontratos por obra (ledger vs tabla `subcontract`).
 */
export async function getOrganizationFinancialDashboard(
  organizationId: string
): Promise<OrganizationFinancialDashboard | null> {
  const projects = await prisma.project.findMany({
    where: { organizationId },
    select: { id: true, name: true, budgetAmount: true },
    orderBy: { name: 'asc' },
  });

  if (projects.length === 0) {
    return {
      generatedAt: new Date().toISOString(),
      projectCount: 0,
      totals: {
        budget: 0,
        payrollCost: 0,
        materialsCost: 0,
        subcontractsCost: 0,
        otherCosts: 0,
        totalCost: 0,
        varianceVsBudget: 0,
        incomeAnticipo: 0,
        incomeEstimaciones: 0,
        profit: 0,
        budgetUtilizationPercent: null,
      },
      projects: [],
    };
  }

  const projectIds = projects.map((p) => p.id);

  const [movementRows, incomeSubtypeRows, subTableRows] = await Promise.all([
    prisma.financialMovement.groupBy({
      by: ['projectId', 'type'],
      where: { organizationId, projectId: { in: projectIds } },
      _sum: { amount: true },
    }),
    prisma.financialMovement.groupBy({
      by: ['projectId', 'subtype'],
      where: {
        organizationId,
        projectId: { in: projectIds },
        type: 'income',
      },
      _sum: { amount: true },
    }),
    prisma.subcontract.groupBy({
      by: ['projectId'],
      where: { projectId: { in: projectIds } },
      _sum: { paidAmount: true },
    }),
  ]);

  const byProjectMoves = new Map<string, PerProjectMoveAgg>();
  for (const row of movementRows) {
    const pid = row.projectId;
    let cur = byProjectMoves.get(pid);
    if (!cur) {
      cur = {
        material: 0,
        payroll: 0,
        subcontract: 0,
        expense: 0,
        adjustment: 0,
        income: 0,
      };
      byProjectMoves.set(pid, cur);
    }
    const sum = toNumber(row._sum?.amount);
    const t = row.type;
    if (t === 'material') cur.material = sum;
    else if (t === 'payroll') cur.payroll = sum;
    else if (t === 'subcontract') cur.subcontract = sum;
    else if (t === 'expense') cur.expense = sum;
    else if (t === 'adjustment') cur.adjustment = sum;
    else if (t === 'income') cur.income = sum;
  }

  const anticipoByProject = new Map<string, number>();
  const estimacionByProject = new Map<string, number>();
  for (const row of incomeSubtypeRows) {
    const sum = toNumber(row._sum?.amount);
    const st = row.subtype;
    if (st === 'anticipo') anticipoByProject.set(row.projectId, sum);
    else if (st === 'estimacion') estimacionByProject.set(row.projectId, sum);
  }

  const subPaidByProject = new Map<string, number>();
  for (const row of subTableRows) {
    subPaidByProject.set(row.projectId, toNumber(row._sum?.paidAmount));
  }

  const projectRows: OrganizationFinancialProjectRow[] = [];
  let totalBudget = 0;
  let totalPayroll = 0;
  let totalMaterials = 0;
  let totalSubcontracts = 0;
  let totalOther = 0;
  let totalCostSum = 0;
  let totalAnticipo = 0;
  let totalEstimacion = 0;

  for (const p of projects) {
    const m = byProjectMoves.get(p.id) ?? {
      material: 0,
      payroll: 0,
      subcontract: 0,
      expense: 0,
      adjustment: 0,
      income: 0,
    };
    const ledgerSub = m.subcontract;
    const tableSub = subPaidByProject.get(p.id) ?? 0;
    const subcontractsCost = resolveSubcontractCost(ledgerSub, tableSub);

    const materialsCost = m.material;
    const payrollCost = m.payroll;
    const otherCosts = m.expense + m.adjustment;
    const totalCost = materialsCost + payrollCost + subcontractsCost + otherCosts;

    const budget = toNumber(p.budgetAmount);
    const anticipo = anticipoByProject.get(p.id) ?? 0;
    const estimacion = estimacionByProject.get(p.id) ?? 0;
    const profit = estimacion - totalCost;
    const varianceVsBudget = budget - totalCost;

    projectRows.push({
      projectId: p.id,
      projectName: p.name,
      budget,
      payrollCost,
      materialsCost,
      subcontractsCost,
      otherCosts,
      totalCost,
      varianceVsBudget,
      incomeEstimaciones: estimacion,
      profit,
    });

    totalBudget += budget;
    totalPayroll += payrollCost;
    totalMaterials += materialsCost;
    totalSubcontracts += subcontractsCost;
    totalOther += otherCosts;
    totalCostSum += totalCost;
    totalAnticipo += anticipo;
    totalEstimacion += estimacion;
  }

  const varianceTotal = totalBudget - totalCostSum;
  const profitTotal = totalEstimacion - totalCostSum;
  let budgetUtilizationPercent: number | null = null;
  if (totalBudget > 0) {
    budgetUtilizationPercent = Math.round((totalCostSum / totalBudget) * 10000) / 100;
  }

  return {
    generatedAt: new Date().toISOString(),
    projectCount: projects.length,
    totals: {
      budget: totalBudget,
      payrollCost: totalPayroll,
      materialsCost: totalMaterials,
      subcontractsCost: totalSubcontracts,
      otherCosts: totalOther,
      totalCost: totalCostSum,
      varianceVsBudget: varianceTotal,
      incomeAnticipo: totalAnticipo,
      incomeEstimaciones: totalEstimacion,
      profit: profitTotal,
      budgetUtilizationPercent,
    },
    projects: projectRows,
  };
}

export type WeeklySummaryPendingOrder = {
  id: string;
  projectId: string;
  projectName: string;
  status: string;
  createdAt: string;
  notes: string | null;
};

export interface WeeklySummaryResult {
  weekStart: string;
  weekEnd: string;
  payroll: {
    /** Percepciones totales (base + bonos): neto + deducciones */
    totalPayroll: number;
    totalDeductions: number;
    totalNet: number;
  };
  pendingSupplierPayments: number;
  pendingOrders: WeeklySummaryPendingOrder[];
}

async function defaultWeekStartForOrg(organizationId: string): Promise<string> {
  const latest = await prisma.payroll.findFirst({
    where: { project: { organizationId } },
    orderBy: { weekStart: 'desc' },
    select: { weekStart: true },
  });
  if (latest) return formatDateToYMDLocal(latest.weekStart);
  const d = new Date();
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return formatDateToYMDLocal(d);
}

/**
 * Corte semanal: agregados de nómina por semana (todas las obras de la org),
 * pagos pendientes a proveedores (pedidos de materiales) y pedidos no comprados.
 */
export async function getWeeklySummary(
  organizationId: string,
  weekStartRaw: string | undefined | null
): Promise<WeeklySummaryResult | null> {
  let weekStart = normalizeWeekStartInput(weekStartRaw ?? undefined);
  if (!weekStart) {
    weekStart = await defaultWeekStartForOrg(organizationId);
  }

  const range = getPayrollWeekRange(weekStart);
  if (!range) return null;

  const payrollRows = await prisma.payroll.findMany({
    where: {
      weekStart: range.start,
      project: { organizationId },
    },
    select: { id: true },
  });
  const payrollIds = payrollRows.map((p) => p.id);

  let totalPayrollDec = new Decimal(0);
  let totalDeductionsDec = new Decimal(0);
  let totalNetDec = new Decimal(0);

  if (payrollIds.length > 0) {
    const items = await prisma.payrollItem.findMany({
      where: { payrollId: { in: payrollIds } },
      select: {
        amount: true,
        discount: true,
        infonavit: true,
        imss: true,
      },
    });
    for (const it of items) {
      const amount = new Decimal(it.amount);
      const discount = new Decimal(it.discount ?? 0);
      const infonavit = new Decimal(it.infonavit ?? 0);
      const imss = new Decimal(it.imss ?? 0);
      totalNetDec = totalNetDec.plus(amount);
      totalDeductionsDec = totalDeductionsDec.plus(discount).plus(infonavit).plus(imss);
      totalPayrollDec = totalPayrollDec.plus(amount.plus(discount).plus(infonavit).plus(imss));
    }
  }

  const orders = await prisma.materialOrder.findMany({
    where: { project: { organizationId } },
    select: {
      id: true,
      status: true,
      createdAt: true,
      notes: true,
      project: { select: { id: true, name: true } },
      purchase: { select: { totalAmount: true } },
      order_invoices: { select: { total_amount: true } },
    },
  });

  const summaries = await getPaymentSummariesForOrders(
    organizationId,
    orders.map((o) => o.id)
  );

  let pendingSupplierDec = new Decimal(0);
  for (const o of orders) {
    const s = summaries.get(o.id);
    if (s?.pendingAmount != null) {
      pendingSupplierDec = pendingSupplierDec.plus(new Decimal(s.pendingAmount));
    }
  }

  const pendingOrders: WeeklySummaryPendingOrder[] = orders
    .filter((o) => o.status === 'pending' || o.status === 'approved')
    .map((o) => ({
      id: o.id,
      projectId: o.project.id,
      projectName: o.project.name,
      status: o.status,
      createdAt: o.createdAt.toISOString(),
      notes: o.notes,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    weekStart,
    weekEnd: formatDateToYMDLocal(range.end),
    payroll: {
      totalPayroll: serializeMoney(totalPayrollDec),
      totalDeductions: serializeMoney(totalDeductionsDec),
      totalNet: serializeMoney(totalNetDec),
    },
    pendingSupplierPayments: serializeMoney(pendingSupplierDec),
    pendingOrders,
  };
}
