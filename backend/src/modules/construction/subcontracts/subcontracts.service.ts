/**
 * Subcontracts Service
 * Handles subcontracts and payments for construction projects.
 */

import { prisma } from '../../../core/db/prisma';
import { safeQueryRawAsync } from '../../../core/db/rawSqlScope';
import { ApiError } from '../../../core/http/apiError';
import { idempotentTransaction } from '../../../core/http/idempotency';
import type { Prisma, SubcontractPaymentType as DbSubcontractPaymentType } from '@prisma/client';
import { parseMoney, parsePositiveMoney } from '../../suppliers/moneyInput';
import { serializeMoney } from '../../../core/money/serializeMoney';
import { financialMovementKeysFromProject } from '../financialMovementProjectScope';

export type SubcontractStatus = 'active' | 'completed' | 'cancelled';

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

type LockedSubcontract = { name: string; project: { id: string; organizationId: string } };

/**
 * Bloquea el subcontrato hasta el fin de la transacción. Todo lo que cambie sus pagos debe tomar
 * este candado ANTES de leer. `null` si no existe en la organización.
 */
async function lockSubcontract(
  tx: Prisma.TransactionClient,
  subcontractId: string,
  organizationId: string
): Promise<LockedSubcontract | null> {
  const [row] = await safeQueryRawAsync(organizationId, async () => {
    return tx.$queryRaw<{ name: string; project_id: string }[]>`
      SELECT s.name, s.project_id FROM subcontracts s
      JOIN projects p ON p.id = s.project_id
      WHERE s.id::text = ${subcontractId} AND p.organization_id = ${organizationId}::uuid
      FOR UPDATE OF s`;
  });
  return row ? { name: row.name, project: { id: row.project_id, organizationId } } : null;
}

/** `paid_amount` = suma real de los pagos. Llamar con el subcontrato bloqueado. */
async function refreshPaidAmount(
  tx: Prisma.TransactionClient,
  subcontractId: string
): Promise<void> {
  const { _sum } = await tx.subcontractPayment.aggregate({
    where: { subcontractId },
    _sum: { amount: true },
  });
  await tx.subcontract.update({
    where: { id: subcontractId },
    data: { paidAmount: _sum.amount ?? 0 },
  });
}

function parseTotalAmount(value: unknown) {
  const amount = parseMoney(value);
  if (!amount) throw ApiError.validation('totalAmount debe ser un número igual o mayor que 0');
  return amount;
}

export interface CreateSubcontractInput {
  name: string;
  totalAmount: number | string;
}

export async function listSubcontracts(
  projectId: string,
  organizationId: string
) {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  const rows = await prisma.subcontract.findMany({
    where: { projectId },
    orderBy: { createdAt: 'desc' },
    include: {
      payments: {
        orderBy: { date: 'desc' },
        select: {
          id: true,
          amount: true,
          type: true,
          date: true,
          receiptPdfPath: true,
          createdAt: true,
        },
      },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    projectId: r.projectId,
    name: r.name,
    totalAmount: serializeMoney(r.totalAmount),
    paidAmount: serializeMoney(r.paidAmount),
    status: r.status,
    createdAt: r.createdAt?.toISOString() ?? '',
    payments: r.payments.map((p) => ({
      id: p.id,
      amount: serializeMoney(p.amount),
      type: p.type,
      date: p.date.toISOString().split('T')[0],
      receiptPdfPath: p.receiptPdfPath ?? null,
      createdAt: p.createdAt?.toISOString() ?? '',
    })),
  }));
}

export async function createSubcontract(
  projectId: string,
  organizationId: string,
  input: CreateSubcontractInput
) {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  const name = input.name?.trim();
  if (!name) throw new Error('name es requerido');

  const totalAmount = parseTotalAmount(input.totalAmount);

  return idempotentTransaction(201, async (tx) => {
    const subcontract = await tx.subcontract.create({
      data: {
        projectId,
        name,
        totalAmount,
        paidAmount: 0,
        status: 'active',
      },
    });

    return {
      id: subcontract.id,
      projectId: subcontract.projectId,
      name: subcontract.name,
      totalAmount: serializeMoney(subcontract.totalAmount),
      paidAmount: serializeMoney(subcontract.paidAmount),
      status: subcontract.status,
      createdAt: subcontract.createdAt?.toISOString() ?? '',
      payments: [],
    };
  });
}

export async function getSubcontractById(
  subcontractId: string,
  organizationId: string
) {
  const subcontract = await prisma.subcontract.findFirst({
    where: {
      id: subcontractId,
      project: { organizationId },
    },
    include: {
      project: { select: { id: true, name: true } },
      payments: { orderBy: { date: 'desc' } },
    },
  });

  if (!subcontract) return null;

  return {
    id: subcontract.id,
    projectId: subcontract.projectId,
    name: subcontract.name,
    totalAmount: serializeMoney(subcontract.totalAmount),
    paidAmount: serializeMoney(subcontract.paidAmount),
    status: subcontract.status,
    createdAt: subcontract.createdAt?.toISOString() ?? '',
    project: subcontract.project,
    payments: subcontract.payments.map((p) => ({
      id: p.id,
      amount: serializeMoney(p.amount),
      type: p.type,
      date: p.date.toISOString().split('T')[0],
      receiptPdfPath: p.receiptPdfPath ?? null,
      createdAt: p.createdAt?.toISOString() ?? '',
    })),
  };
}

export async function updateSubcontract(
  subcontractId: string,
  organizationId: string,
  data: { name?: string; totalAmount?: number | string; status?: SubcontractStatus }
) {
  const existing = await prisma.subcontract.findFirst({
    where: {
      id: subcontractId,
      project: { organizationId },
    },
  });
  if (!existing) return null;

  const updateData: Record<string, unknown> = {};
  if (data.name !== undefined) updateData.name = data.name.trim();
  if (data.totalAmount !== undefined) {
    updateData.totalAmount = parseTotalAmount(data.totalAmount);
  }
  if (data.status !== undefined) updateData.status = data.status;

  const up = await prisma.subcontract.updateMany({
    where: {
      id: subcontractId,
      project: { organizationId },
    },
    data: updateData,
  });
  if (up.count !== 1) return null;

  const subcontract = await prisma.subcontract.findFirst({
    where: {
      id: subcontractId,
      project: { organizationId },
    },
    include: { payments: true },
  });
  if (!subcontract) return null;

  return {
    id: subcontract.id,
    projectId: subcontract.projectId,
    name: subcontract.name,
    totalAmount: serializeMoney(subcontract.totalAmount),
    paidAmount: serializeMoney(subcontract.paidAmount),
    status: subcontract.status,
    createdAt: subcontract.createdAt?.toISOString() ?? '',
    payments: subcontract.payments.map((p) => ({
      id: p.id,
      amount: serializeMoney(p.amount),
      type: p.type,
      date: p.date.toISOString().split('T')[0],
      receiptPdfPath: p.receiptPdfPath ?? null,
      createdAt: p.createdAt?.toISOString() ?? '',
    })),
  };
}

export async function deleteSubcontract(
  subcontractId: string,
  organizationId: string
) {
  return prisma.$transaction(async (tx) => {
    const subcontract = await lockSubcontract(tx, subcontractId, organizationId);
    if (!subcontract) return null;

    const payments = await tx.subcontractPayment.findMany({
      where: { subcontractId },
      select: { id: true },
    });
    await tx.financialMovement.deleteMany({
      where: {
        type: 'subcontract',
        referenceId: { in: payments.map((p) => p.id) },
        organizationId,
        projectId: subcontract.project.id,
      },
    });
    await tx.subcontract.deleteMany({
      where: {
        id: subcontractId,
        project: { organizationId },
      },
    });
    return { deleted: true };
  });
}

export interface CreatePaymentInput {
  amount: number | string;
  /** Valor ya mapeado a enum Prisma (ver addPaymentHandler) */
  type: DbSubcontractPaymentType;
  date: string;
}

export async function addPayment(
  subcontractId: string,
  organizationId: string,
  input: CreatePaymentInput
) {
  const amount = parsePositiveMoney(input.amount);
  if (!amount) throw ApiError.validation('amount debe ser un número mayor que 0');
  const date = new Date(input.date);
  if (isNaN(date.getTime())) throw ApiError.validation('date inválida');

  return idempotentTransaction(201, async (tx) => {
    const subcontract = await lockSubcontract(tx, subcontractId, organizationId);
    if (!subcontract) return null;

    const payment = await tx.subcontractPayment.create({
      data: {
        subcontractId,
        amount,
        type: input.type,
        date,
      },
    });
    await refreshPaidAmount(tx, subcontractId);
    await tx.financialMovement.create({
      data: {
        ...financialMovementKeysFromProject(subcontract.project),
        type: 'subcontract',
        subtype: 'subcontract_payment',
        referenceId: payment.id,
        concept: `Pago subcontrato - ${subcontract.name}`,
        amount,
      },
    });

    return {
      id: payment.id,
      subcontractId: payment.subcontractId,
      amount: serializeMoney(payment.amount),
      type: payment.type,
      date: payment.date.toISOString().split('T')[0],
      receiptPdfPath: payment.receiptPdfPath ?? null,
      createdAt: payment.createdAt?.toISOString() ?? '',
    };
  });
}

export async function deletePayment(
  paymentId: string,
  organizationId: string
) {
  const payment = await prisma.subcontractPayment.findFirst({
    where: {
      id: paymentId,
      subcontract: { project: { organizationId } },
    },
    select: { subcontractId: true },
  });
  if (!payment) return null;

  return prisma.$transaction(async (tx) => {
    const subcontract = await lockSubcontract(tx, payment.subcontractId, organizationId);
    if (!subcontract) return null;

    const deleted = await tx.subcontractPayment.deleteMany({
      where: { id: paymentId, subcontractId: payment.subcontractId },
    });
    if (deleted.count === 0) return null; // otra petición lo borró mientras esperábamos
    await tx.financialMovement.deleteMany({
      where: {
        type: 'subcontract',
        referenceId: paymentId,
        organizationId,
        projectId: subcontract.project.id,
      },
    });
    await refreshPaidAmount(tx, payment.subcontractId);
    return { deleted: true };
  });
}
