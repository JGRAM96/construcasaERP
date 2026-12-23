/**
 * Rutas bajo /organization/:id (singular) — alias de /organizations/:id
 */

import { Router } from 'express';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import { exportOrganization, deleteOrganization } from '../controllers/organizations.controller';
import { requireAdminOfOrganizationParam } from '../../../core/middleware/authorizationGuard';

const router = Router();

router.get(
  '/:id/export',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requireAdminOfOrganizationParam,
  exportOrganization
);
router.delete('/:id', authenticateUser, requireAdminOfOrganizationParam, deleteOrganization);

export const organizationByIdRoutes = router;
