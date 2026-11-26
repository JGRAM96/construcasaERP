/**
 * Permissions Routes
 * GET /permissions - List all (admin) or current role permissions
 * GET /permissions/me - Current user's role permissions
 * PATCH /permissions/:id - Update permission (admin only)
 */

import { Router } from 'express';
import { authenticateUser } from '../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../core/organizations/organization.middleware';
import { requirePermission } from '../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../core/plans/ensureActiveSubscription';
import {
  listPermissionsHandler,
  getMyPermissionsHandler,
  updatePermissionHandler,
} from './permissions.controller';

export const permissionsRouter = Router();

permissionsRouter.get(
  '/',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('organization', 'canView'),
  listPermissionsHandler
);

permissionsRouter.get(
  '/me',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('organization', 'canView'),
  getMyPermissionsHandler
);

permissionsRouter.patch(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('organization', 'canEdit'),
  updatePermissionHandler
);
