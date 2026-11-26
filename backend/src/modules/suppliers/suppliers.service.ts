/**
 * Suppliers Service
 * Handles database operations for suppliers.
 * All suppliers are scoped by organization.
 */

import { Decimal } from '@prisma/client/runtime/library';
import { prisma } from '../../core/db/prisma';
import { serializeMoney } from '../../core/money/serializeMoney';

export interface CreateSupplierInput {
  name: string;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
}

export interface UpdateSupplierInput {
  name?: string;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
}

const supplierSelect = {
  id: true,
  organizationId: true,
  name: true,
  contactName: true,
  phone: true,
  email: true,
  address: true,
  notes: true,
  createdAt: true,
} as const;

/**
 * Lists all suppliers for an organization.
 */
export async function listSuppliersForOrganization(organizationId: string) {
  return prisma.supplier.findMany({
    where: { organizationId },
    orderBy: { name: 'asc' },
    select: supplierSelect,
  });
}

export type SupplierInvoiceRow = {
  orderId: string;
  purchaseId: string;
  date: string;
  amount: number;
  invoiceUrl: string | null;
};

export type SupplierOverviewProjectGroup = {
  projectId: string;
  projectName: string;
  invoices: SupplierInvoiceRow[];
};

/**
 * Proveedores con compras registradas (material_purchases.supplier_id), agrupadas por obra.
 */
export async function listSuppliersPurchaseOverview(organizationId: string): Promise<{
  suppliers: Array<{
    id: string;
    name: string;
    relatedOrderCount: number;
    byProject: SupplierOverviewProjectGroup[];
  }>;
}> {
  const suppliers = await prisma.supplier.findMany({
    where: { organizationId },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      materialPurchases: {
        select: {
          id: true,
          orderId: true,
          totalAmount: true,
          invoiceUrl: true,
          createdAt: true,
          order: {
            select: {
              project: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  return {
    suppliers: suppliers.map((s) => {
      const byProject = new Map<string, SupplierOverviewProjectGroup>();
      for (const mp of s.materialPurchases) {
        const proj = mp.order.project;
        if (!byProject.has(proj.id)) {
          byProject.set(proj.id, {
            projectId: proj.id,
            projectName: proj.name,
            invoices: [],
          });
        }
        byProject.get(proj.id)!.invoices.push({
          orderId: mp.orderId,
          purchaseId: mp.id,
          date: mp.createdAt?.toISOString() ?? '',
          amount: serializeMoney(mp.totalAmount as Decimal | number),
          invoiceUrl: mp.invoiceUrl,
        });
      }
      return {
        id: s.id,
        name: s.name,
        relatedOrderCount: s.materialPurchases.length,
        byProject: [...byProject.values()],
      };
    }),
  };
}

/**
 * Creates a new supplier in the organization.
 */
export async function createSupplier(
  organizationId: string,
  input: CreateSupplierInput
) {
  const name = input.name?.trim();
  if (!name) {
    throw new Error('name is required');
  }

  return prisma.supplier.create({
    data: {
      organizationId,
      name,
      contactName: input.contactName?.trim() ?? null,
      phone: input.phone?.trim() ?? null,
      email: input.email?.trim() ?? null,
      address: input.address?.trim() ?? null,
      notes: input.notes?.trim() ?? null,
    },
    select: supplierSelect,
  });
}

/**
 * Gets a supplier by ID if it belongs to the organization.
 */
export async function getSupplierById(
  supplierId: string,
  organizationId: string
) {
  return prisma.supplier.findFirst({
    where: { id: supplierId, organizationId },
    select: supplierSelect,
  });
}

/**
 * Updates a supplier if it belongs to the organization.
 */
export async function updateSupplier(
  supplierId: string,
  organizationId: string,
  input: UpdateSupplierInput
) {
  const existing = await prisma.supplier.findFirst({
    where: { id: supplierId, organizationId },
  });
  if (!existing) return null;

  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name.trim();
  if (input.contactName !== undefined) data.contactName = input.contactName?.trim() ?? null;
  if (input.phone !== undefined) data.phone = input.phone?.trim() ?? null;
  if (input.email !== undefined) data.email = input.email?.trim() ?? null;
  if (input.address !== undefined) data.address = input.address?.trim() ?? null;
  if (input.notes !== undefined) data.notes = input.notes?.trim() ?? null;

  const up = await prisma.supplier.updateMany({
    where: { id: supplierId, organizationId },
    data,
  });
  if (up.count !== 1) return null;
  return prisma.supplier.findFirst({
    where: { id: supplierId, organizationId },
    select: supplierSelect,
  });
}

/**
 * Deletes a supplier if it belongs to the organization.
 */
export async function deleteSupplier(
  supplierId: string,
  organizationId: string
): Promise<boolean> {
  const existing = await prisma.supplier.findFirst({
    where: { id: supplierId, organizationId },
  });
  if (!existing) return false;

  const del = await prisma.supplier.deleteMany({
    where: { id: supplierId, organizationId },
  });
  return del.count === 1;
}
