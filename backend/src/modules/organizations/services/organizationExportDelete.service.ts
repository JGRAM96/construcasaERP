/**
 * Exportación JSON y eliminación en cascada de una organización.
 */

import type { Prisma } from '@prisma/client';
import { prisma } from '../../../core/db/prisma';
import { runWithBypassOrganizationScope } from '../../../core/db/organizationContext';
import { supabase } from '../../../core/supabase/client';

const CONTRACTS_BUCKET = 'contracts';

/**
 * Deben coincidir con:
 * - `payrollReceipt.service.ts` → PAYROLL_RECEIPTS_PREFIX
 * - `subcontractReceipt.service.ts` → STORAGE_PREFIX
 */
const PAYROLL_RECEIPTS_PATH_PREFIX = 'payroll-receipts';
const SUBCONTRACT_RECEIPTS_PATH_PREFIX = 'subcontract-receipts';

/** Serializa Decimal, BigInt y Dates para JSON */
function toExportJson(data: unknown): string {
  return JSON.stringify(
    data,
    (_key, value) => {
      if (value === null || value === undefined) return value;
      if (typeof value === 'bigint') return value.toString();
      if (typeof value === 'object') {
        const ctor = (value as { constructor?: { name?: string } }).constructor?.name;
        if (ctor === 'Decimal' || ctor === 'PrismaDecimal') {
          return (value as { toString: () => string }).toString();
        }
      }
      if (value instanceof Date) return value.toISOString();
      return value;
    },
    2
  );
}

export async function buildOrganizationExport(organizationId: string) {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      id: true,
      name: true,
      planType: true,
      createdAt: true,
      ownerId: true,
    },
  });

  if (!organization) {
    return null;
  }

  const [projects, workers, contracts, financialMovements] = await Promise.all([
    prisma.project.findMany({
      where: { organizationId },
      include: {
        estimations: true,
        subcontracts: { include: { payments: true } },
        materialOrders: { include: { items: true, purchase: true } },
        workers: true,
      },
    }),
    prisma.worker.findMany({
      where: { organizationId },
      include: {
        assignments: true,
        attendances: true,
        documents: true,
      },
    }),
    prisma.contract.findMany({ where: { organizationId } }),
    prisma.financialMovement.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const projectIds = projects.map((p) => p.id);

  const payrolls =
    projectIds.length > 0
      ? await prisma.payroll.findMany({
          where: { projectId: { in: projectIds } },
          include: { items: true },
        })
      : [];

  return {
    exportedAt: new Date().toISOString(),
    version: 1,
    organization,
    projects,
    workers,
    payrolls,
    contracts,
    financialMovements,
    suppliers: await prisma.supplier.findMany({ where: { organizationId } }),
    invitations: await prisma.organizationInvitation.findMany({ where: { organizationId } }),
    contractTemplatesCustom: await prisma.contractTemplateCustom.findMany({
      where: { organizationId },
    }),
  };
}

export function serializeExportPayload(payload: Awaited<ReturnType<typeof buildOrganizationExport>>): string {
  if (!payload) throw new Error('No export payload');
  return toExportJson(payload);
}

/**
 * Elimina recursivamente objetos bajo el bucket `contracts` para los prefijos
 * usados al subir archivos: raíz de org, recibos de nómina y recibos de subcontrato.
 * (Cada prefijo se borra con la misma lógica recursiva; ver servicios de upload para paths.)
 */
export async function deleteOrganizationStorageFiles(organizationId: string): Promise<void> {
  async function removePath(path: string): Promise<void> {
    const { data: entries, error } = await supabase.storage.from(CONTRACTS_BUCKET).list(path, {
      limit: 1000,
    });
    if (error) {
      console.warn('[org-delete] list storage failed:', path, error.message);
      return;
    }
    for (const entry of entries ?? []) {
      const childPath = path ? `${path}/${entry.name}` : entry.name;
      if (entry.metadata === null || entry.metadata === undefined) {
        await removePath(childPath);
      } else {
        const { error: rmErr } = await supabase.storage.from(CONTRACTS_BUCKET).remove([childPath]);
        if (rmErr) console.warn('[org-delete] remove failed:', childPath, rmErr.message);
      }
    }
  }

  // `organizationId/…` — contratos laborales, quick-contract, workers/, orders-invoices/, supplier-payment-receipts/, etc.
  await removePath(organizationId);
  // `payroll-receipts/{organizationId}/…` y `subcontract-receipts/{organizationId}/…` no cuelgan bajo la carpeta raíz del UUID
  await removePath(`${PAYROLL_RECEIPTS_PATH_PREFIX}/${organizationId}`);
  await removePath(`${SUBCONTRACT_RECEIPTS_PATH_PREFIX}/${organizationId}`);
}

/**
 * Elimina todos los datos de la organización en un orden seguro (sin errores FK) y borra la fila `Organization`.
 * Debe ejecutarse dentro de `runWithBypassOrganizationScope` (o con ALS de org) por el middleware Prisma.
 *
 * Orden resumido: recibos/nómina → workerContracts → contracts → asistencias/docs trabajador →
 * pedidos materiales → movimientos → subcontratos/estimaciones → proyectos → trabajadores →
 * plantillas → proveedores → membresías/invitaciones → organización.
 */
export async function deleteOrganizationDeep(organizationId: string): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      const org = await tx.organization.findUnique({
        where: { id: organizationId },
        select: { id: true },
      });
      if (!org) {
        throw new Error('Organización no encontrada');
      }

      const projectRows = await tx.project.findMany({
        where: { organizationId },
        select: { id: true },
      });
      const projectIds = projectRows.map((p) => p.id);

      const workerRows = await tx.worker.findMany({
        where: { organizationId },
        select: { id: true },
      });
      const workerIds = workerRows.map((w) => w.id);

      // 1–2: Nóminas (cascade: ítems y recibos; recibos referencian worker con RESTRICT — se eliminan con la nómina)
      if (projectIds.length > 0) {
        await tx.payroll.deleteMany({
          where: { projectId: { in: projectIds } },
        });
      }

      // 3: Worker contracts (plantilla, obra, trabajador)
      const wcOr: Prisma.WorkerContractWhereInput[] = [];
      if (projectIds.length > 0) {
        wcOr.push({ projectId: { in: projectIds } });
      }
      if (workerIds.length > 0) {
        wcOr.push({ workerId: { in: workerIds } });
      }
      if (wcOr.length > 0) {
        await tx.workerContract.deleteMany({ where: { OR: wcOr } });
      }

      // 4: Contratos (org, obra o trabajador de la empresa)
      const contractOr: Prisma.ContractWhereInput[] = [{ organizationId }];
      if (projectIds.length > 0) {
        contractOr.push({ projectId: { in: projectIds } });
      }
      if (workerIds.length > 0) {
        contractOr.push({ workerId: { in: workerIds } });
      }
      await tx.contract.deleteMany({ where: { OR: contractOr } });

      // 5–6: Asistencias y documentos / auditoría de trabajadores (antes de borrar workers)
      if (workerIds.length > 0) {
        await tx.attendance.deleteMany({ where: { workerId: { in: workerIds } } });
        await tx.workerDocument.deleteMany({ where: { workerId: { in: workerIds } } });
        await tx.workerAuditLog.deleteMany({ where: { workerId: { in: workerIds } } });
      }

      // 7: Pedidos de material (ítems y compra en cascade)
      if (projectIds.length > 0) {
        await tx.materialOrder.deleteMany({
          where: { projectId: { in: projectIds } },
        });
      }

      // 8: Movimientos financieros (ledger por obra)
      await tx.financialMovement.deleteMany({ where: { organizationId } });

      // 9: Subcontratos (pagos en cascade)
      if (projectIds.length > 0) {
        await tx.subcontractPayment.deleteMany({
          where: { subcontract: { projectId: { in: projectIds } } },
        });
        await tx.subcontract.deleteMany({
          where: { projectId: { in: projectIds } },
        });
      }

      // 10: Estimaciones
      if (projectIds.length > 0) {
        await tx.estimation.deleteMany({
          where: { projectId: { in: projectIds } },
        });
      }

      // 11: Asignaciones obra–trabajador
      const wpOr: Prisma.WorkerProjectWhereInput[] = [];
      if (projectIds.length > 0) {
        wpOr.push({ projectId: { in: projectIds } });
      }
      if (workerIds.length > 0) {
        wpOr.push({ workerId: { in: workerIds } });
      }
      if (wpOr.length > 0) {
        await tx.workerProject.deleteMany({ where: { OR: wpOr } });
      }

      // 12–13: Proyectos (residente puede referenciar User)
      await tx.project.updateMany({
        where: { organizationId },
        data: { residentUserId: null },
      });
      await tx.project.deleteMany({ where: { organizationId } });

      // 14: Trabajadores
      await tx.worker.deleteMany({ where: { organizationId } });

      // 15: Plantillas personalizadas (versiones en cascade)
      const templates = await tx.contractTemplateCustom.findMany({
        where: { organizationId },
        select: { id: true },
      });
      const templateIds = templates.map((t) => t.id);
      if (templateIds.length > 0) {
        await tx.contractTemplateVersion.deleteMany({
          where: { templateId: { in: templateIds } },
        });
      }
      await tx.contractTemplateCustom.deleteMany({ where: { organizationId } });

      // 16: Proveedores
      await tx.supplier.deleteMany({ where: { organizationId } });

      // 17–18: Membresías e invitaciones
      await tx.organizationUser.deleteMany({ where: { organizationId } });
      await tx.organizationInvitation.deleteMany({ where: { organizationId } });

      // 19: Organización
      await tx.organization.delete({ where: { id: organizationId } });
    },
    {
      maxWait: 60000,
      timeout: 120000,
    }
  );
}

/**
 * Igual que {@link deleteOrganizationDeep}, ejecutado con bypass de alcance de organización (Prisma middleware).
 */
export async function deleteOrganizationWithCascade(organizationId: string): Promise<void> {
  await runWithBypassOrganizationScope(async () => deleteOrganizationDeep(organizationId));
}
