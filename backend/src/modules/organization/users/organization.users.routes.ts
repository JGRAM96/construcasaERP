/**
 * Organization Users Routes
 * Mount at /organization
 * Security: requirePermission('organization','canEdit')
 */

import { Router } from 'express';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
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

organizationUsersRouter.use(authenticateUser);
organizationUsersRouter.use(attachOrganizationId);
organizationUsersRouter.use(ensureOrganizationPlan);
organizationUsersRouter.use(requirePermission('organization', 'canEdit'));

/** Invitaciones (crear / reenviar / cancelar) no dependen de suscripción activa — trial o lectura no deben bloquear invitar. */
organizationUsersRouter.post(
  '/invite',
  planGuardUserCapacity,
  inviteUserHandler
);
organizationUsersRouter.post('/invitations/:id/resend', resendInvitationHandler);
organizationUsersRouter.delete('/invitations/:id', deleteInvitationHandler);

/** Gestión de miembros existentes: requiere suscripción para mutaciones (alineado con ensureActiveSubscription). */
organizationUsersRouter.get('/users', listUsersHandler);
organizationUsersRouter.patch(
  '/users/:userId/role',
  ensureActiveSubscription,
  updateRoleHandler
);
organizationUsersRouter.delete(
  '/users/:userId',
  ensureActiveSubscription,
  removeUserHandler
);
