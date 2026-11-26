/**
 * Guards de plan por organización: límites y flags de módulo (no por usuario).
 * Requiere `ensureOrganizationPlan` antes en la cadena de middlewares.
 */

import { Request, Response, NextFunction } from 'express';

function requirePlanContext(req: Request, res: Response): boolean {
  const ctx = req.organizationPlanContext;
  if (!ctx) {
    res.status(500).json({
      error: 'Configuration error',
      message: 'ensureOrganizationPlan debe ejecutarse antes del plan guard',
    });
    return false;
  }
  return true;
}

function requireOrgId(req: Request, res: Response): boolean {
  if (!req.organizationId) {
    res.status(400).json({
      error: 'Validation error',
      message: 'Se requiere organización activa.',
    });
    return false;
  }
  return true;
}

/**
 * Generación de contratos (motor legal, contratos, nómina PDF, quick si aplica flag).
 */
export async function planGuardContracts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user?.id) {
      res.status(401).json({ error: 'No autorizado', message: 'Usuario no autenticado' });
      return;
    }
    if (!requireOrgId(req, res)) return;
    if (!requirePlanContext(req, res)) return;

    const { definition } = req.organizationPlanContext!;
    if (!definition.contractGeneration) {
      res.status(403).json({
        error: 'Plan insuficiente',
        message: 'Tu plan no incluye generación de contratos. Actualiza a PRO o ENTERPRISE.',
      });
      return;
    }

    next();
  } catch (error) {
    console.error('[PlanGuard] Error:', error);
    res.status(500).json({
      error: 'Error al validar plan',
      message: error instanceof Error ? error.message : 'Error desconocido',
    });
  }
}

/**
 * Contrato rápido: mismo criterio que contratos (flag contractGeneration).
 */
export const planGuardQuickContract = planGuardContracts;

/** Antes de crear obra: projectCount < maxProjects */
export function planGuardProjectCapacity(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!requirePlanContext(req, res)) return;
  const { definition, usage } = req.organizationPlanContext!;
  if (usage.projectCount >= definition.maxProjects) {
    res.status(403).json({
      error: 'Plan limit reached',
      message: `Límite de obras alcanzado (${definition.maxProjects}). Actualiza tu plan para crear más proyectos.`,
    });
    return;
  }
  next();
}

/** Antes de crear trabajador: workerCount < maxWorkers */
export function planGuardWorkerCapacity(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!requirePlanContext(req, res)) return;
  const { definition, usage } = req.organizationPlanContext!;
  if (usage.workerCount >= definition.maxWorkers) {
    res.status(403).json({
      error: 'Plan limit reached',
      message: `Límite de trabajadores alcanzado (${definition.maxWorkers}). Actualiza tu plan.`,
    });
    return;
  }
  next();
}

/**
 * Antes de añadir miembro (p. ej. invitación): usuarios actuales &lt; maxUsers del plan.
 */
export function planGuardUserCapacity(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!requirePlanContext(req, res)) return;
  const { definition, usage } = req.organizationPlanContext!;
  const maxUsers = definition.maxUsers;
  const currentUsers = usage.users;
  if (currentUsers >= maxUsers) {
    res.status(403).json({
      error: 'Plan limit reached',
      message: `Has alcanzado el límite de usuarios (${maxUsers}) de tu plan`,
    });
    return;
  }
  next();
}

/** @deprecated Usar `planGuardUserCapacity` */
export const planGuardMemberCapacity = planGuardUserCapacity;

export function planGuardFinancialAccess(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!requirePlanContext(req, res)) return;
  if (!req.organizationPlanContext!.definition.financialAccess) {
    res.status(403).json({
      error: 'Plan insuficiente',
      message: 'El módulo financiero requiere plan PRO o ENTERPRISE.',
    });
    return;
  }
  next();
}

export function planGuardSubcontractAccess(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!requirePlanContext(req, res)) return;
  if (!req.organizationPlanContext!.definition.subcontractAccess) {
    res.status(403).json({
      error: 'Plan insuficiente',
      message: 'Subcontratos requieren plan PRO o ENTERPRISE.',
    });
    return;
  }
  next();
}

export function planGuardGlobalDashboard(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!requirePlanContext(req, res)) return;
  if (!req.organizationPlanContext!.definition.globalDashboard) {
    res.status(403).json({
      error: 'Plan insuficiente',
      message: 'El tablero global requiere plan PRO o ENTERPRISE.',
    });
    return;
  }
  next();
}
