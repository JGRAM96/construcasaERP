/**
 * Organizations Controller
 * Endpoints for multi-organization management.
 */

import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../../../core/db/prisma';
import {
  runWithBypassOrganizationScope,
  runWithOrganizationContext,
} from '../../../core/db/organizationContext';
import {
  createOrganization as createOrg,
  getOrganizationsForUser,
} from '../services/organizations.service';
import { parseOrganizationPlanType } from '../../../core/plans/plan.service';
import {
  trashOrganizationStorageFiles,
  deleteOrganizationWithCascade,
} from '../services/organizationExportDelete.service';
import { buildOrganizationExportXlsxBuffer } from '../services/organizationExportXlsx.service';
import { isAccountAdminRole } from '../../../core/organizations/accountRole';

/**
 * POST /organizations
 * Creates a new organization.
 */
export async function createOrganization(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({
      error: 'No autorizado',
      message: 'Usuario no autenticado',
    });
    return;
  }

  const { name } = req.body as { name?: string };
  const userEmail = (req.user as { email?: string | null })?.email;

  const result = await createOrg(userId, name ?? '', userEmail);

  if (!result.success) {
    res.status(400).json({
      error: result.error,
      message: result.message,
    });
    return;
  }

  res.status(201).json(result.organization);
}

/**
 * GET /organizations/me
 * Returns organizations for the current user.
 */
export async function getMyOrganizations(
  req: Request,
  res: Response
): Promise<void> {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({
      error: 'No autorizado',
      message: 'Usuario no autenticado',
    });
    return;
  }

  const organizations = await getOrganizationsForUser(userId);
  res.json({ organizations });
}

async function assertMember(userId: string, organizationId: string) {
  return runWithBypassOrganizationScope(() =>
    prisma.organizationUser.findFirst({
      where: { userId, organizationId },
    })
  );
}

async function assertOrgAdmin(userId: string, organizationId: string): Promise<boolean> {
  return runWithBypassOrganizationScope(async () => {
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { ownerId: true },
    });
    if (!org) return false;
    if (org.ownerId === userId) return true;
    const m = await prisma.organizationUser.findFirst({
      where: { userId, organizationId },
    });
    if (!m) return false;
    return isAccountAdminRole(m.role);
  });
}

async function isOrgOwner(userId: string, organizationId: string): Promise<boolean> {
  return runWithBypassOrganizationScope(async () => {
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { ownerId: true },
    });
    if (!org) return false;
    if (org.ownerId === userId) return true;
    const m = await prisma.organizationUser.findFirst({
      where: { userId, organizationId },
    });
    return m?.role.trim().toLowerCase() === 'owner';
  });
}

/**
 * GET /organizations/:id/export
 * Excel (.xlsx) legible: resumen de obras, personal, proveedores, nóminas y movimientos recientes.
 * (El PDF de informe sigue usando buildOrganizationExport en otro módulo.)
 */
export async function exportOrganization(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'No autorizado', message: 'Usuario no autenticado' });
      return;
    }

    const { id } = req.params;
    if (!id || id === 'me') {
      res.status(400).json({ error: 'Bad request', message: 'ID de organización inválido' });
      return;
    }

    const member = await assertMember(userId, id);
    if (!member) {
      res.status(403).json({ error: 'Forbidden', message: 'No tienes acceso a esta organización' });
      return;
    }

    if (!isAccountAdminRole(member.role)) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message:
          'Solo el propietario o un administrador de la empresa puede exportar la configuración y los datos.',
      });
      return;
    }

    const pack = await runWithOrganizationContext(id, () => buildOrganizationExportXlsxBuffer(id));
    if (!pack) {
      res.status(404).json({ error: 'Not found', message: 'Organización no encontrada' });
      return;
    }

    const { buffer, downloadFilename } = pack;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  } catch (error) {
    console.error('[exportOrganization]', error);
    res.status(500).json({
      error: 'Error al exportar',
      message: error instanceof Error ? error.message : 'Error desconocido',
    });
  }
}

/**
 * DELETE /organizations/:id
 * Solo administradores / propietario. Elimina datos en cascada y archivos en Storage.
 */
export async function deleteOrganization(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'No autorizado', message: 'Usuario no autenticado' });
      return;
    }

    const { id } = req.params;
    if (!id || id === 'me') {
      res.status(400).json({ error: 'Bad request', message: 'ID de organización inválido' });
      return;
    }

    const ok = await isOrgOwner(userId, id);
    if (!ok) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Solo el propietario puede eliminar la empresa',
      });
      return;
    }

    await runWithOrganizationContext(id, async () => {
      // Primero la base (en transacción); los archivos solo se apartan si eso se confirmó.
      await deleteOrganizationWithCascade(id);
      await trashOrganizationStorageFiles(id);
    });

    res.json({ ok: true, message: 'Organización eliminada' });
  } catch (error) {
    console.error('[deleteOrganization]', error);
    res.status(500).json({
      error: 'Error al eliminar',
      message: error instanceof Error ? error.message : 'Error desconocido',
    });
  }
}

/**
 * POST /organizations/:id/upgrade-plan
 * Ajuste manual de plan (solo desarrollo; en producción responde 403).
 * Requiere X-Organization-Id = :id y ser propietario.
 * Body: { planType: 'BASIC' | 'PRO' | 'ENTERPRISE' }
 */
export async function upgradeOrganizationPlan(req: Request, res: Response): Promise<void> {
  try {
    if (process.env.NODE_ENV === 'production') {
      res.status(403).json({
        error: 'Forbidden',
        message:
          'Manual plan upgrade is disabled in production. Use Stripe billing.',
      });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'No autorizado', message: 'Usuario no autenticado' });
      return;
    }

    const { id } = req.params;
    if (!id || id === 'me') {
      res.status(400).json({ error: 'Bad request', message: 'ID de organización inválido' });
      return;
    }

    if (!req.organizationId || id !== req.organizationId) {
      res.status(400).json({
        error: 'Validation error',
        message: 'El ID de la URL debe coincidir con la organización activa (X-Organization-Id).',
      });
      return;
    }

    const raw = (req.body as { planType?: string })?.planType;
    if (raw == null || typeof raw !== 'string' || !raw.trim()) {
      res.status(400).json({
        error: 'Validation error',
        message: 'planType es requerido (BASIC, PRO o ENTERPRISE).',
      });
      return;
    }

    const planType = parseOrganizationPlanType(raw.trim());

    const org = await runWithBypassOrganizationScope(() =>
      prisma.organization.findUnique({
        where: { id },
        select: { ownerId: true },
      })
    );

    if (!org) {
      res.status(404).json({ error: 'Not found', message: 'Organización no encontrada' });
      return;
    }

    if (!isAccountAdminRole(req.role)) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Solo el propietario o un administrador puede cambiar el plan.',
      });
      return;
    }

    await prisma.organization.update({
      where: { id },
      data: {
        isTrial: false,
        trialEndsAt: null,
        planType,
      },
    });

    res.json({
      ok: true,
      planType,
      isTrial: false,
      trialEndsAt: null,
    });
  } catch (error) {
    console.error('[upgradeOrganizationPlan]', error);
    res.status(500).json({
      error: 'Error al actualizar el plan',
      message: error instanceof Error ? error.message : 'Error desconocido',
    });
  }
}

/**
 * PATCH /organizations/:id/complete-onboarding
 * Onboarding sin suscripción activa: actualiza nombre y marca onboarding completado.
 * Requiere X-Organization-Id = :id y rol owner.
 */
export async function completeOnboardingHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const { id } = req.params;
    if (!id || id === 'me') {
      res.status(400).json({
        error: 'Validation error',
        message: 'ID de organización inválido',
      });
      return;
    }

    if (!req.organizationId || req.organizationId !== id) {
      res.status(403).json({
        error: 'Forbidden',
        message:
          'La organización activa debe coincidir con el ID de la URL (X-Organization-Id).',
      });
      return;
    }

    if (!isAccountAdminRole(req.role)) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Solo el propietario o un administrador puede completar el onboarding.',
      });
      return;
    }

    const { name } = req.body as { name?: unknown };
    if (name == null || typeof name !== 'string') {
      res.status(400).json({
        error: 'Validation error',
        message: 'name es requerido y debe ser un string',
      });
      return;
    }

    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      res.status(400).json({
        error: 'Validation error',
        message: 'name debe tener entre 2 y 100 caracteres',
      });
      return;
    }

    const updated = await prisma.organization.update({
      where: { id },
      data: { name: trimmed, onboardingCompleted: true },
      select: {
        id: true,
        name: true,
        onboardingCompleted: true,
        planType: true,
        subscriptionStatus: true,
      },
    });

    res.json({
      success: true,
      organization: updated,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      res.status(404).json({
        error: 'Not found',
        message: 'Organización no encontrada',
      });
      return;
    }
    console.error('[completeOnboardingHandler]', error);
    res.status(500).json({
      error: 'Error al completar onboarding',
      message: error instanceof Error ? error.message : 'Error desconocido',
    });
  }
}
