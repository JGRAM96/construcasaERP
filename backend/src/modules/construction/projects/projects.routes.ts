/**
 * Projects Routes
 * Endpoints for construction project management.
 */

import { Router } from 'express';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { requirePermission } from '../../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import {
  planGuardFinancialAccess,
  planGuardProjectCapacity,
} from '../../../core/plans/planGuard';
import {
  listProjects,
  createProjectHandler,
  getProject,
  getProjectCosts,
  getFinancialMovementsHandler,
  getCostHistoryHandler,
  registerIncomeHandler,
  patchProject,
  deleteProjectHandler,
} from './projects.controller';
import { exportProjectSummary } from '../../projects/exportSummary.controller';

const router = Router();

router.get(
  '/',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  listProjects
);
// RBAC test integration
router.post(
  '/',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardProjectCapacity,
  requirePermission('projects', 'canCreate'),
  createProjectHandler
);
router.get(
  '/:projectId/costs',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardFinancialAccess,
  getProjectCosts
);
router.get(
  '/:projectId/financial-movements',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardFinancialAccess,
  getFinancialMovementsHandler
);
router.get(
  '/:projectId/cost-history',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardFinancialAccess,
  getCostHistoryHandler
);
router.post(
  '/:projectId/income',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardFinancialAccess,
  requirePermission('financial', 'canApprove'),
  registerIncomeHandler
);
router.get(
  '/:id/export-summary',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  exportProjectSummary
);
router.get(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  getProject
);
router.patch(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('projects', 'canEdit'),
  patchProject
);
router.delete(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('projects', 'canDelete'),
  deleteProjectHandler
);

export const projectsRoutes = router;
