/**
 * Estimations Routes
 * Mount at /projects
 * GET /projects/:projectId/estimations
 * POST /projects/:projectId/estimations
 * POST /projects/:projectId/estimations/:estimationId/mark-paid
 */

import { Router } from 'express';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { requirePermission } from '../../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import {
  listEstimationsHandler,
  createEstimationHandler,
  markEstimationPaidHandler,
} from './estimations.controller';

const router = Router();

router.get(
  '/:projectId/estimations',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('estimations', 'canView'),
  listEstimationsHandler
);

router.post(
  '/:projectId/estimations',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('estimations', 'canCreate'),
  createEstimationHandler
);

router.post(
  '/:projectId/estimations/:estimationId/mark-paid',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('estimations', 'canApprove'),
  markEstimationPaidHandler
);

export const estimationsRouter = router;
