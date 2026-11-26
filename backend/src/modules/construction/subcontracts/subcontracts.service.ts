/**
 * Subcontracts Service
 * Handles subcontracts and payments for construction projects.
 */

import { prisma } from '../../../core/db/prisma';
import type { SubcontractPaymentType as DbSubcontractPaymentType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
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

  const totalAmount = new Decimal(
    typeof input.totalAmount === 'string'
      ? parseFloat(input.totalAmount) || 0
      : input.totalAmount
  );

  const subcontract = await prisma.subcontract.create({
    data: {
      projectId,
      name,
      totalAmount,
      paidAmount: 0,
      status: 'active',
    },
    include: {
      payments: true,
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
    updateData.totalAmount = new Decimal(
      typeof data.totalAmount === 'string'
        ? parseFloat(data.totalAmount) || 0
        : data.totalAmount
    );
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
  const existing = await prisma.subcontract.findFirst({
    where: {
      id: subcontractId,
      project: { organizationId },
    },
  });
  if (!existing) return null;

  const paymentIds = await prisma.subcontractPayment.findMany({
    where: { subcontractId },
    select: { id: true },
  });

  await prisma.$transaction(async (tx) => {
    if (paymentIds.length > 0) {
      await tx.financialMovement.deleteMany({
        where: {
          type: 'subcontract',
          referenceId: { in: paymentIds.map((p) => p.id) },
          organizationId,
          projectId: existing.projectId,
        },
      });
    }
    await tx.subcontract.deleteMany({
      where: {
        id: subcontractId,
        project: { organizationId },
      },
    });
  });
  return { deleted: true };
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
  const subcontract = await prisma.subcontract.findFirst({
    where: {
      id: subcontractId,
      project: { organizationId },
    },
    include: {
      project: { select: { id: true, organizationId: true } },
    },
  });
  if (!subcontract) return null;

  const amount = new Decimal(
    typeof input.amount === 'string' ? parseFloat(input.amount) || 0 : input.amount
  );
  const date = new Date(input.date);
  if (isNaN(date.getTime())) throw new Error('date inválida');

  const newPaidAmount = new Decimal(subcontract.paidAmount ?? 0).add(amount);

  const payment = await prisma.$transaction(async (tx) => {
    const created = await tx.subcontractPayment.create({
      data: {
        subcontractId,
        amount,
        type: input.type,
        date,
      },
    });
    await tx.subcontract.updateMany({
      where: {
        id: subcontractId,
        project: { organizationId },
      },
      data: { paidAmount: newPaidAmount },
    });
    await tx.financialMovement.create({
      data: {
        ...financialMovementKeysFromProject(subcontract.project),
        type: 'subcontract',
        subtype: 'subcontract_payment',
        referenceId: created.id,
        concept: `Pago subcontrato - ${subcontract.name}`,
        amount,
      },
    });
    return created;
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
    include: { subcontract: true },
  });
  if (!payment) return null;

  const newPaidAmount = new Decimal(
    payment.subcontract.paidAmount ?? 0
  ).sub(payment.amount);

  await prisma.$transaction(async (tx) => {
    await tx.financialMovement.deleteMany({
      where: {
        type: 'subcontract',
        referenceId: paymentId,
        organizationId,
        projectId: payment.subcontract.projectId,
      },
    });
    await tx.subcontractPayment.deleteMany({
      where: {
        id: paymentId,
        subcontract: { project: { organizationId } },
      },
    });
    await tx.subcontract.updateMany({
      where: {
        id: payment.subcontractId,
        project: { organizationId },
      },
      data: { paidAmount: newPaidAmount },
    });
  });

  return { deleted: true };
}
