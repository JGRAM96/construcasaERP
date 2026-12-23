/**
 * Organization Users Routes
 * Mount at /organization
 * Security: requirePermission('organization','canEdit')
 */

import { Router, type RequestHandler } from 'express';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { isAccountAdminRole } from '../../../core/organizations/accountRole';
import { ApiError, sendApiError } from '../../../core/http/apiError';
import { requirePermission } from '../../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import { planGuardUserCapacity } from '../../../core/plans/planGuard';
import {
  listUsersHandler,
  updateRoleHandler,
  removeUserHandler,
  inviteUserHandler,
} from './organization.users.controller';
import {
  deleteInvitationHandler,
  resendInvitationHandler,
} from '../invitations/invitations.controller';

export const organizationUsersRouter = Router();

/**
 * Invitar, cambiar roles y quitar usuarios es solo de propietario/administrador,
 * aunque RBAC_ENFORCE esté apagado: si no, cualquiera podría subirse el rol.
 */
const requireAccountAdmin: RequestHandler = (req, res, next) => {
  if (isAccountAdminRole(req.role)) {
    next();
    return;
  }
  sendApiError(
    res,
    ApiError.forbidden('Solo el propietario o un administrador puede gestionar usuarios.')
  );
};

organizationUsersRouter.use(authenticateUser);
organizationUsersRouter.use(attachOrganizationId);
organizationUsersRouter.use(ensureOrganizationPlan);
organizationUsersRouter.use(requirePermission('organization', 'canEdit'));

/** Invitaciones (crear / reenviar / cancelar) no dependen de suscripción activa — trial o lectura no deben bloquear invitar. */
organizationUsersRouter.post(
  '/invite',
  requireAccountAdmin,
  planGuardUserCapacity,
  inviteUserHandler
);
organizationUsersRouter.post('/invitations/:id/resend', requireAccountAdmin, resendInvitationHandler);
organizationUsersRouter.delete('/invitations/:id', requireAccountAdmin, deleteInvitationHandler);

/** Gestión de miembros existentes: requiere suscripción para mutaciones (alineado con ensureActiveSubscription). */
organizationUsersRouter.get('/users', listUsersHandler);
organizationUsersRouter.patch(
  '/users/:userId/role',
  requireAccountAdmin,
  ensureActiveSubscription,
  updateRoleHandler
);
organizationUsersRouter.delete(
  '/users/:userId',
  requireAccountAdmin,
  ensureActiveSubscription,
  removeUserHandler
);
