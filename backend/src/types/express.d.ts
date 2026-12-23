/**
 * Extensión de tipos para Express Request
 * Permite acceder a req.user y req.organizationId después de los middlewares
 * de autenticación y organización.
 *
 * Plan comercial: solo `req.organizationPlanContext` (fuente `Organization.planType`).
 * No usar `user_plans` ni campos de plan en el usuario.
 */

import type { OrganizationPlanContext } from '../core/plans/plan.service';

declare global {
  namespace Express {
    /** Lo asigna authenticateUser: id de la fila en `users` y correo verificado en minúsculas. */
    interface UserPayload {
      id: string;
      email?: string;
      organizationId?: string;
    }

    interface Request {
      user?: UserPayload;
      organizationId?: string;
      /** Plan y uso de la org activa (`ensureOrganizationPlan`) */
      organizationPlanContext?: OrganizationPlanContext;
      /** Rol de membresía en la org activa (OrganizationUser.role); usado p. ej. por ensureActiveSubscription */
      role?: string;
    }
  }
}

export {};
