/**
 * RBAC Middleware
 * Enforces role-based permissions using the RolePermission table.
 * Must run after attachOrganizationId (requires req.role).
 *
 * Env:
 *   RBAC_ENFORCE=false — skips all checks (default: enforced)
 *   RBAC_LOG_ONLY=true|false — if true, log denial but allow request
 */

import { Request, Response, NextFunction } from 'express';
import { findRolePermissionWithOrgFallback } from '../../modules/permissions/permissions.service';
import { isAccountAdminRole } from '../organizations/accountRole';
import { isRbacEnforced } from '../config/internalMode';
import { isProduction } from '../logging/logger';
import { asAuthorizationGuard } from './authorizationGuard';

export type PermissionAction =
  | 'canView'
  | 'canCreate'
  | 'canEdit'
  | 'canDelete'
  | 'canApprove';

function normalizeRole(role: string | undefined): string {
  if (!role) return '';
  const r = role.toLowerCase().trim();
  if (isAccountAdminRole(r)) return 'admin';
  return r;
}

function shouldEnforce(): boolean {
  return isRbacEnforced();
}

function isLogOnly(): boolean {
  return process.env.RBAC_LOG_ONLY === 'true';
}

/** Lo que hace falta para decidir; `req` ya lo cumple tras attachOrganizationId. */
export type PermissionSubject = { role?: string; organizationId?: string };

/** Misma decisión que `requirePermission`, para usarla dentro de una respuesta. */
export async function hasPermission(
  subject: PermissionSubject,
  resource: string,
  action: PermissionAction
): Promise<boolean> {
  if (!shouldEnforce() || isLogOnly()) return true;
  const role = normalizeRole(subject.role);
  if (!role) return false;
  const perm = await findRolePermissionWithOrgFallback(role, resource, subject.organizationId);
  return perm?.[action] === true;
}

function logResult(
  role: string,
  resource: string,
  action: PermissionAction,
  result: 'ALLOWED' | 'DENIED',
  reason?: string
): void {
  if (isProduction) {
    console.log(
      JSON.stringify({
        component: 'rbac',
        role,
        resource,
        action,
        result,
        ...(reason ? { reason } : {}),
        ts: new Date().toISOString(),
      })
    );
    return;
  }
  const msg = `[RBAC] role=${role} resource=${resource} action=${action} result=${result}`;
  console.log(reason ? `${msg} reason=${reason}` : msg);
}

function deny(
  res: Response,
  role: string,
  resource: string,
  action: PermissionAction,
  reason: string
): void {
  logResult(role, resource, action, 'DENIED', reason);
  res.status(403).json({
    error: 'Forbidden',
    message: 'No tienes permiso para realizar esta acción',
  });
}

/**
 * Middleware factory: requirePermission(resource, action)
 * Returns middleware that checks RolePermission table.
 */
export function requirePermission(
  resource: string,
  action: PermissionAction
): (req: Request, res: Response, next: NextFunction) => Promise<void> {
  return asAuthorizationGuard(async function (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const role = req.role as string | undefined;
    const normalizedRole = normalizeRole(role);

    // Skip if RBAC not enforced and not in log-only mode
    if (!shouldEnforce() && !isLogOnly()) {
      next();
      return;
    }

    // No role
    if (!normalizedRole) {
      if (isLogOnly()) {
        logResult(role ?? '(none)', resource, action, 'DENIED', 'no role');
        next();
        return;
      }
      deny(res, role ?? '(none)', resource, action, 'no role in organization');
      return;
    }

    const organizationId =
      typeof req.organizationId === 'string'
        ? req.organizationId.trim()
        : undefined;

    const perm = await findRolePermissionWithOrgFallback(
      normalizedRole,
      resource,
      organizationId
    );

    if (!perm) {
      if (isLogOnly()) {
        logResult(normalizedRole, resource, action, 'DENIED', 'record not found');
        next();
        return;
      }
      deny(res, normalizedRole, resource, action, 'permission not configured');
      return;
    }

    const allowed = perm[action] === true;
    if (!allowed) {
      if (isLogOnly()) {
        logResult(normalizedRole, resource, action, 'DENIED', 'action flag false');
        next();
        return;
      }
      deny(res, normalizedRole, resource, action, 'action flag false');
      return;
    }

    logResult(normalizedRole, resource, action, 'ALLOWED');
    next();
  });
}
