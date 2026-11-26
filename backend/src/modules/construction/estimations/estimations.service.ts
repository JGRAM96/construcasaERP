/**
 * Estimations Service
 * Handles project estimations for residents (amount, date, PDF).
 */

import { prisma } from '../../../core/db/prisma';
import { Decimal } from '@prisma/client/runtime/library';
import { financialMovementKeysFromProject } from '../financialMovementProjectScope';

export interface CreateEstimationInput {
  amount: number | string;
  estimationDate: string;
  pdfUrl?: string;
}

function toNumber(d: Decimal | null | undefined): number {
  if (d == null) return 0;
  return typeof d === 'object' && 'toNumber' in d
    ? (d as Decimal).toNumber()
    : Number(d);
}

/**
 * Verifies project exists and belongs to organization.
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
 * Lists all estimations for a project.
 */
export async function listEstimations(
  projectId: string,
  organizationId: string
) {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  const rows = await prisma.estimation.findMany({
    where: { projectId },
    orderBy: { estimationDate: 'desc' },
    select: {
      id: true,
      amount: true,
      estimationDate: true,
      pdfUrl: true,
      isPaid: true,
      createdAt: true,
    },
  });

  return rows.map((r) => ({
    id: r.id,
    amount: toNumber(r.amount),
    estimationDate: r.estimationDate.toISOString().split('T')[0],
    pdfUrl: r.pdfUrl,
    isPaid: r.isPaid,
    createdAt: r.createdAt?.toISOString() ?? '',
  }));
}

/**
 * Creates a new estimation for a project.
 */
export async function createEstimation(
  projectId: string,
  organizationId: string,
  input: CreateEstimationInput & { pdfUrl?: string }
) {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  const amount = new Decimal(
    typeof input.amount === 'string' ? parseFloat(input.amount) || 0 : input.amount
  );
  const estimationDate = new Date(input.estimationDate);

  if (isNaN(estimationDate.getTime())) {
    throw new Error('estimationDate inválida');
  }

  const estimation = await prisma.estimation.create({
    data: {
      projectId,
      amount,
      estimationDate,
      pdfUrl: input.pdfUrl?.trim() || null,
    },
    select: {
      id: true,
      amount: true,
      estimationDate: true,
      pdfUrl: true,
      isPaid: true,
      createdAt: true,
    },
  });

  return {
    id: estimation.id,
    amount: toNumber(estimation.amount),
    estimationDate: estimation.estimationDate.toISOString().split('T')[0],
    pdfUrl: estimation.pdfUrl,
    isPaid: estimation.isPaid,
    createdAt: estimation.createdAt?.toISOString() ?? '',
  };
}

/**
 * Marks an estimation as paid and creates a FinancialMovement.
 * Requires admin (financial.canApprove).
 */
export async function markEstimationPaid(
  estimationId: string,
  organizationId: string,
  amount: number
) {
  const amountDecimal = new Decimal(
    typeof amount === 'string' ? parseFloat(String(amount)) || 0 : amount
  );
  if (amountDecimal.lte(0)) {
    throw new Error('amount debe ser mayor a 0');
  }

  return prisma.$transaction(async (tx) => {
    const estimation = await tx.estimation.findFirst({
      where: {
        id: estimationId,
        isPaid: false,
        project: { organizationId },
      },
      include: { project: true },
    });
    if (!estimation) {
      return null;
    }

    const mark = await tx.estimation.updateMany({
      where: {
        id: estimationId,
        isPaid: false,
        project: { organizationId },
      },
      data: { isPaid: true },
    });
    if (mark.count !== 1) {
      return null;
    }

    const movement = await tx.financialMovement.create({
      data: {
        ...financialMovementKeysFromProject(estimation.project),
        type: 'income',
        subtype: 'estimacion',
        referenceId: estimationId,
        concept: 'Estimación cobrada',
        amount: amountDecimal,
      },
      select: { id: true, amount: true, createdAt: true },
    });

    return {
      estimation: {
        id: estimation.id,
        isPaid: true,
        amount: toNumber(estimation.amount),
        estimationDate: estimation.estimationDate.toISOString().split('T')[0],
      },
      movement: {
        id: movement.id,
        amount: toNumber(movement.amount),
        createdAt: movement.createdAt.toISOString(),
      },
    };
  });
}

/**
 * Gets the last estimation date for a project (for alerts).
 */
export async function getLastEstimationDate(projectId: string): Promise<Date | null> {
  const last = await prisma.estimation.findFirst({
    where: { projectId },
    orderBy: { estimationDate: 'desc' },
    select: { estimationDate: true },
  });
  return last?.estimationDate ?? null;
}
