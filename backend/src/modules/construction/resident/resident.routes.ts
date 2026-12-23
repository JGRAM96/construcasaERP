/**
 * Resident Dashboard Routes
 * Mount at /projects
 * GET /projects/:projectId/resident-summary
 */

import { Router } from 'express';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import { getResidentSummaryHandler } from './resident.controller';
import { requirePermission } from '../../../core/middleware/requirePermission';
import { hideFieldsWithout, hideProjectAmounts } from '../../../core/middleware/fieldPermission';

const router = Router();

router.get(
  '/:projectId/resident-summary',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('projects', 'canView'),
  hideProjectAmounts,
  hideFieldsWithout('estimations', 'canView', ['estimations']),
  getResidentSummaryHandler
);

export const residentRouter = router;
