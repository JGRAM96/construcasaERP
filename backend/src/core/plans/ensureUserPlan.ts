/**
 * Carga el plan y uso de la organización activa (`Organization.planType` + conteos).
 * Debe ejecutarse después de `authenticateUser` y `attachOrganizationId`.
 *
 * No lee `user_plans` ni asigna `req.userPlan`.
 *
 * @deprecated Import preferido: `ensureOrganizationPlan`. `ensureUserPlan` es alias solo por compatibilidad de nombres.
 */

import { Request, Response, NextFunction } from 'express';
import { loadOrganizationPlanContext } from './plan.service';

export async function ensureOrganizationPlan(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({
      error: 'No autorizado',
      message: 'Usuario no autenticado',
    });
    return;
  }

  const organizationId = req.organizationId;
  if (!organizationId) {
    res.status(400).json({
      error: 'Validation error',
      message: 'Se requiere organización. Envía X-Organization-Id o selecciona una organización.',
    });
    return;
  }

  try {
    const ctx = await loadOrganizationPlanContext(organizationId);
    if (!ctx) {
      res.status(404).json({
        error: 'Not found',
        message: 'Organización no encontrada',
      });
      return;
    }
    req.organizationPlanContext = ctx;
    next();
  } catch (err) {
    console.error('[ensureOrganizationPlan] Error:', err);
    res.status(500).json({
      error: 'Error interno',
      message: 'No se pudo cargar el plan de la organización',
    });
  }
}

/** @deprecated Usar `ensureOrganizationPlan`; se mantiene para imports existentes en rutas. */
export const ensureUserPlan = ensureOrganizationPlan;
