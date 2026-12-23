/**
 * Exportación JSON y eliminación en cascada de una organización.
 */

import type { Prisma } from '@prisma/client';
import { prisma } from '../../../core/db/prisma';
import { runWithBypassOrganizationScope } from '../../../core/db/organizationContext';
import { moveOrganizationTreeToTrash } from '../../../core/storage/localStorage.service';

const CONTRACTS_BUCKET = 'contracts';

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
 * Aparta los archivos de una organización ya borrada de la base (van a la papelera, no se destruyen).
 * Un fallo se registra: la base ya se borró y los archivos quedan donde estaban.
 */
export async function trashOrganizationStorageFiles(organizationId: string): Promise<void> {
  const { errors } = await moveOrganizationTreeToTrash(CONTRACTS_BUCKET, organizationId);
  for (const { path, error } of errors) {
    console.warn('[org-delete] no se pudo mover a la papelera:', path, error.message);
  }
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

      // Pagos a proveedor: FK RESTRICT hacia pedidos y proveedores, van antes que ambos.
      await tx.supplierPayment.deleteMany({ where: { organizationId } });

      // Programas de obra: FK sin cascada hacia proyectos.
      if (projectIds.length > 0) {
        await tx.project_schedules.deleteMany({ where: { project_id: { in: projectIds } } });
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
