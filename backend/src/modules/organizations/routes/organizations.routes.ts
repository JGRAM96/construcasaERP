/**
 * Organizations Routes
 * Multi-organization endpoints.
 */

import { Router } from 'express';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import {
  createOrganization,
  getMyOrganizations,
  exportOrganization,
  deleteOrganization,
  upgradeOrganizationPlan,
  completeOnboardingHandler,
} from '../controllers/organizations.controller';
import { requireAccountAdmin, requireAdminOfOrganizationParam } from '../../../core/middleware/authorizationGuard';

const router = Router();

router.post('/', authenticateUser, createOrganization);
router.get('/me', authenticateUser, getMyOrganizations);

/** PATCH /organizations/:id/complete-onboarding — nombre + onboardingCompleted (sin suscripción) */
router.patch(
  '/:id/complete-onboarding',
  authenticateUser,
  attachOrganizationId,
  requireAccountAdmin,
  completeOnboardingHandler
);

/** POST /organizations/:id/upgrade-plan — ajuste manual de plan (usar Stripe en flujo normal) */
router.post(
  '/:id/upgrade-plan',
  authenticateUser,
  attachOrganizationId,
  requireAccountAdmin,
  upgradeOrganizationPlan
);

/** GET /organizations/:id/export — también montado en /organization/:id/export */
router.get(
  '/:id/export',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requireAdminOfOrganizationParam,
  exportOrganization
);
/** DELETE /organizations/:id — también montado en /organization/:id */
router.delete('/:id', authenticateUser, requireAdminOfOrganizationParam, deleteOrganization);

export const organizationRoutes = router;
