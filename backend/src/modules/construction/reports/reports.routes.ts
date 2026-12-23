/**
 * Reports Routes
 * Endpoints for construction project reports.
 */

import { Router } from 'express';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { requirePermission } from '../../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import {
  planGuardFinancialAccess,
  planGuardGlobalDashboard,
} from '../../../core/plans/planGuard';
import {
  getFinancialSummaryHandler,
  getOrganizationFinancialDashboardHandler,
  getWeeklySummaryHandler,
} from './reports.controller';


const router = Router();

/**
 * GET /reports/financial-dashboard
 * Totales organizacionales: nómina (ledger), materiales, subcontratos, presupuesto vs real, utilidad.
 */
router.get(
  '/financial-dashboard',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardGlobalDashboard,
  requirePermission('reports', 'canView'),
  getOrganizationFinancialDashboardHandler
);

/**
 * GET /reports/weekly-summary?weekStart=YYYY-MM-DD (opcional)
 */
router.get(
  '/weekly-summary',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canView'),
  requirePermission('financial', 'canView'),
  getWeeklySummaryHandler
);

/**
 * GET /projects/:id/financial-summary
 * Returns budget, materialsCost, laborCost, otherCosts, totalCost, marginEstimated
 */
router.get(
  '/projects/:id/financial-summary',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardFinancialAccess,
  requirePermission('reports', 'canView'),
  getFinancialSummaryHandler
);

export const reportsRoutes = router;
