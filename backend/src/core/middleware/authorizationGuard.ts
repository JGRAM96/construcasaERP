/**
 * Marca de los middlewares que autorizan (no solo autentican).
 * `tests/security/routeAuthorization.test.ts` recorre todas las rutas y falla si alguna no tiene uno.
 * Es una propiedad enumerable porque express-async-errors envuelve los handlers y solo copia esas.
 */

import type { RequestHandler } from 'express';
import { runWithBypassOrganizationScope } from '../db/organizationContext';
import { prisma } from '../db/prisma';
import { ApiError, sendApiError } from '../http/apiError';
import { isAccountAdminRole } from '../organizations/accountRole';

export function asAuthorizationGuard<T extends (...args: never[]) => unknown>(fn: T): T {
  return Object.assign(fn, { isAuthorizationGuard: true });
}

/** Propietario o administrador de la organización activa. No depende de RBAC_ENFORCE. */
export const requireAccountAdmin: RequestHandler = asAuthorizationGuard((req, res, next) => {
  if (isAccountAdminRole(req.role)) {
    next();
    return;
  }
  sendApiError(
    res,
    ApiError.forbidden('Solo el propietario o un administrador puede realizar esta acción.')
  );
});

/** Propietario o administrador de la organización `:id` de la URL (puede no ser la activa). */
export const requireAdminOfOrganizationParam: RequestHandler = asAuthorizationGuard(
  async (req, res, next) => {
    const userId = req.user?.id;
    const memberships = userId
      ? await runWithBypassOrganizationScope(() =>
          prisma.organizationUser.findMany({
            where: { userId },
            select: { organizationId: true, role: true },
          })
        )
      : [];
    const target = memberships.find((m) => m.organizationId === req.params.id);
    if (isAccountAdminRole(target?.role)) {
      next();
      return;
    }
    sendApiError(
      res,
      ApiError.forbidden('Solo el propietario o un administrador puede realizar esta acción.')
    );
  }
);
