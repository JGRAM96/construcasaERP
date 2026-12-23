/**
 * Projects Service
 * Handles database operations for construction projects.
 * All projects are scoped by organization.
 */

import { prisma } from '../../../core/db/prisma';
import { runWithBypassOrganizationScope } from '../../../core/db/organizationContext';
import { Decimal } from '@prisma/client/runtime/library';
import { serializeMoney } from '../../../core/money/serializeMoney';
import { idempotentTransaction } from '../../../core/http/idempotency';
import { parsePositiveMoney } from '../../suppliers/moneyInput';
import { calculateProjectCost } from './projectCost.service';
import { financialMovementKeysFromProject } from '../financialMovementProjectScope';

function serializeProjectMoney<
  T extends { budgetAmount: unknown; contractExtensionAmount?: unknown | null },
>(
  row: T
): Omit<T, 'budgetAmount' | 'contractExtensionAmount'> & {
  budgetAmount: number;
  contractExtensionAmount: number | null;
} {
  const ext = row.contractExtensionAmount;
  return {
    ...row,
    budgetAmount: serializeMoney(row.budgetAmount as Decimal | number | null),
    contractExtensionAmount:
      ext === null || ext === undefined ? null : serializeMoney(ext as Decimal | number | null),
  };
}

export interface CreateProjectInput {
  name: string;
  clientName: string;
  location?: string;
  budgetAmount: number | string;
  startDate?: string;
  endDate?: string;
  residentUserId?: string;
}

export interface UpdateProjectInput {
  name?: string;
  clientName?: string;
  location?: string;
  latitude?: number | null;
  longitude?: number | null;
  budgetAmount?: number | string;
  startDate?: string;
  endDate?: string;
  status?: string;
  residentUserId?: string | null;
  contractExtensionAmount?: number | string | null;
  contractExtensionDays?: number | null;
}

/**
 * Verifies the user has access to the organization.
 */
export async function getUserOrganizationId(
  userId: string,
  organizationId?: string
): Promise<string | null> {
  return runWithBypassOrganizationScope(async () => {
    if (organizationId) {
      const membership = await prisma.organizationUser.findFirst({
        where: { userId, organizationId },
      });
      return membership ? organizationId : null;
    }
    const membership = await prisma.organizationUser.findFirst({
      where: { userId },
      select: { organizationId: true },
    });
    return membership?.organizationId ?? null;
  });
}

const projectSelectWithResident = {
  id: true,
  name: true,
  clientName: true,
  location: true,
  latitude: true,
  longitude: true,
  budgetAmount: true,
  startDate: true,
  endDate: true,
  status: true,
  contractExtensionAmount: true,
  contractExtensionDays: true,
  createdAt: true,
  residentUser: {
    select: { id: true, name: true, email: true },
  },
} as const;

/**
 * Verifies the user belongs to the organization.
 */
export async function isUserInOrganization(
  userId: string,
  organizationId: string
): Promise<boolean> {
  const membership = await prisma.organizationUser.findFirst({
    where: { userId, organizationId },
  });
  return !!membership;
}

/**
 * Lists all projects for an organization.
 */
export async function getProjectsForOrganization(organizationId: string) {
  const rows = await prisma.project.findMany({
    where: { organizationId },
    orderBy: { createdAt: 'desc' },
    select: projectSelectWithResident,
  });
  return rows.map(serializeProjectMoney);
}

/**
 * Creates a new project in the organization.
 */
export async function createProject(
  organizationId: string,
  input: CreateProjectInput
) {
  if (input.residentUserId) {
    const belongs = await isUserInOrganization(input.residentUserId, organizationId);
    if (!belongs) {
      throw new Error('residentUserId: el usuario no pertenece a la organización');
    }
  }

  const startDate = input.startDate ? new Date(input.startDate) : null;
  const endDate = input.endDate ? new Date(input.endDate) : null;
  const budgetAmount = new Decimal(
    typeof input.budgetAmount === 'string'
      ? parseFloat(input.budgetAmount) || 0
      : input.budgetAmount
  );

  const created = await prisma.project.create({
    data: {
      organizationId,
      name: input.name.trim(),
      clientName: input.clientName.trim(),
      location: input.location?.trim() ?? null,
      budgetAmount,
      startDate,
      endDate,
      status: 'active',
      residentUserId: input.residentUserId ?? null,
    },
    select: projectSelectWithResident,
  });
  return serializeProjectMoney(created);
}

export interface ProjectCostSummary {
  totalCost: number;
  payrollCost: number;
  materialCost: number;
  /** Subcontratos (ledger o tabla `subcontract`, misma regla que `calculateProjectCost`). */
  subcontractCost: number;
  /** Gastos/adjustments en ledger (no incluidos en materialCost/payroll/subcontract). */
  otherCosts: number;
  /** payroll + material + subcontract */
  directCost: number;
  budget: number;
  marginVsBudget: number;
  income: number;
  /** Anticipo + estimaciones (dinero disponible). */
  dineroDisponible: number;
  /** Solo estimaciones cobradas (ingresos reales). */
  ingresosReales: number;
  /** Utilidad real = ingresosReales - totalCost (totalCost incluye otros). NO incluye anticipo. */
  profit: number;
  /** ISO — mismo instante que el cálculo */
  computedAt?: string;
}

/**
 * Resumen de costos vía {@link calculateProjectCost} (única fuente de verdad).
 */
export async function getProjectCostSummary(
  projectId: string,
  organizationId: string
): Promise<ProjectCostSummary | null> {
  const calc = await calculateProjectCost(projectId, organizationId);
  if (!calc) return null;

  return {
    totalCost: calc.totalCost,
    payrollCost: calc.payrollCost,
    materialCost: calc.materialsCost,
    subcontractCost: calc.subcontractsCost,
    otherCosts: calc.otherCosts,
    directCost: calc.directCost,
    budget: calc.budget,
    marginVsBudget: calc.marginVsBudget,
    income: calc.totalIncomeLedger,
    dineroDisponible: calc.incomeAnticipo + calc.incomeEstimaciones,
    ingresosReales: calc.incomeEstimaciones,
    profit: calc.profit,
    computedAt: calc.computedAt,
  };
}

export type IncomeSubtype = 'anticipo' | 'estimacion';

export interface RegisterIncomeInput {
  amount: number;
  subtype: IncomeSubtype;
  concept: string;
}

/**
 * Registers manual income for a project.
 * Requires admin (financial.canApprove).
 */
export async function registerProjectIncome(
  projectId: string,
  organizationId: string,
  input: RegisterIncomeInput
) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true, organizationId: true },
  });
  if (!project) return null;

  const movementKeys = financialMovementKeysFromProject(project);

  const amount = parsePositiveMoney(input.amount);
  if (!amount) {
    throw new Error('amount debe ser mayor a 0');
  }

  return idempotentTransaction(201, async (tx) => {
    const movement = await tx.financialMovement.create({
      data: {
        ...movementKeys,
        type: 'income',
        subtype: input.subtype,
        concept: input.concept.trim(),
        amount,
      },
      select: {
        id: true,
        type: true,
        subtype: true,
        concept: true,
        amount: true,
        createdAt: true,
      },
    });

    return {
      id: movement.id,
      type: movement.type,
      subtype: movement.subtype,
      concept: movement.concept,
      amount: serializeMoney(movement.amount as Decimal | number | null),
      createdAt: movement.createdAt.toISOString(),
    };
  });
}

export interface FinancialMovementItem {
  date: string;
  type: string;
  subtype: string | null;
  concept: string;
  amount: number;
}

/**
 * Lists financial movements for a project, ordered by date DESC.
 */
export async function getProjectFinancialMovements(
  projectId: string,
  organizationId: string
): Promise<FinancialMovementItem[] | null> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true },
  });
  if (!project) return null;

  const movements = await prisma.financialMovement.findMany({
    where: { projectId, organizationId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      type: true,
      subtype: true,
      concept: true,
      amount: true,
      createdAt: true,
    },
  });

  return movements.map((m) => ({
    date: m.createdAt.toISOString().split('T')[0],
    type: m.type,
    subtype: m.subtype,
    concept: m.concept,
    amount: serializeMoney(m.amount as Decimal | number | null),
  }));
}

export type ProjectCostHistoryWeek = {
  /** Lunes de la semana (YYYY-MM-DD), UTC */
  week: string;
  payroll: number;
  materials: number;
  subcontracts: number;
  total: number;
};

/** Lunes de la semana en UTC a partir de la fecha del movimiento. */
function weekStartMondayUtc(date: Date): string {
  const d = new Date(date);
  const wd = d.getUTCDay();
  const diff = wd === 0 ? -6 : 1 - wd;
  const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diff);
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * Costos por semana según fecha del movimiento en ledger (payroll, material, subcontract).
 */
export async function getProjectCostHistoryByWeek(
  projectId: string,
  organizationId: string
): Promise<ProjectCostHistoryWeek[] | null> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true },
  });
  if (!project) return null;

  const movements = await prisma.financialMovement.findMany({
    where: {
      projectId,
      organizationId,
      type: { in: ['payroll', 'material', 'subcontract'] },
    },
    select: { type: true, amount: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });

  const bucket = new Map<
    string,
    { payroll: number; materials: number; subcontracts: number }
  >();

  for (const m of movements) {
    const week = weekStartMondayUtc(m.createdAt);
    const amt = serializeMoney(m.amount as Decimal | number | null);
    let row = bucket.get(week);
    if (!row) {
      row = { payroll: 0, materials: 0, subcontracts: 0 };
      bucket.set(week, row);
    }
    if (m.type === 'payroll') row.payroll += amt;
    else if (m.type === 'material') row.materials += amt;
    else if (m.type === 'subcontract') row.subcontracts += amt;
  }

  const weeks = [...bucket.keys()].sort();
  return weeks.map((week) => {
    const b = bucket.get(week)!;
    const total = b.payroll + b.materials + b.subcontracts;
    return {
      week,
      payroll: b.payroll,
      materials: b.materials,
      subcontracts: b.subcontracts,
      total,
    };
  });
}

/**
 * Gets a project by ID if it belongs to the organization.
 */
export async function getProjectById(
  projectId: string,
  organizationId: string
) {
  const row = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: projectSelectWithResident,
  });
  return row ? serializeProjectMoney(row) : null;
}

/**
 * Updates a project if it belongs to the organization.
 */
export async function updateProject(
  projectId: string,
  organizationId: string,
  input: UpdateProjectInput
) {
  const existing = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
  });

  if (!existing) {
    return null;
  }

  if (input.residentUserId !== undefined && input.residentUserId !== null) {
    const belongs = await isUserInOrganization(input.residentUserId, organizationId);
    if (!belongs) {
      throw new Error('residentUserId: el usuario no pertenece a la organización');
    }
  }

  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name.trim();
  if (input.clientName !== undefined) data.clientName = input.clientName.trim();
  if (input.location !== undefined) data.location = input.location?.trim() ?? null;
  if (input.latitude !== undefined) data.latitude = input.latitude;
  if (input.longitude !== undefined) data.longitude = input.longitude;
  if (input.status !== undefined) data.status = input.status;
  if (input.startDate !== undefined) data.startDate = input.startDate ? new Date(input.startDate) : null;
  if (input.endDate !== undefined) data.endDate = input.endDate ? new Date(input.endDate) : null;
  if (input.residentUserId !== undefined) data.residentUserId = input.residentUserId;
  if (input.contractExtensionAmount !== undefined) {
    data.contractExtensionAmount =
      input.contractExtensionAmount === null
        ? null
        : new Decimal(
            typeof input.contractExtensionAmount === 'string'
              ? parseFloat(input.contractExtensionAmount) || 0
              : input.contractExtensionAmount
          );
  }
  if (input.contractExtensionDays !== undefined) data.contractExtensionDays = input.contractExtensionDays;
  if (input.budgetAmount !== undefined) {
    data.budgetAmount = new Decimal(
      typeof input.budgetAmount === 'string'
        ? parseFloat(input.budgetAmount) || 0
        : input.budgetAmount
    );
  }

  const up = await prisma.project.updateMany({
    where: { id: projectId, organizationId },
    data,
  });
  if (up.count !== 1) {
    return null;
  }
  const updated = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: projectSelectWithResident,
  });
  if (!updated) return null;
  return serializeProjectMoney(updated);
}

/**
 * Deletes a project and all related records (cascade handled by Prisma).
 * Returns true if deleted, false if project not found or not in organization.
 */
export async function deleteProject(
  projectId: string,
  organizationId: string
): Promise<boolean> {
  const existing = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
  });
  if (!existing) return false;

  const del = await prisma.project.deleteMany({
    where: { id: projectId, organizationId },
  });
  return del.count === 1;
}

export { calculateProjectCost, resolveSubcontractCost } from './projectCost.service';
