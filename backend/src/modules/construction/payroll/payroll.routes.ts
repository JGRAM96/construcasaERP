/**
 * Payroll Routes
 * Endpoints for construction payroll.
 */

import { Router, Request, Response, NextFunction } from 'express';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { requirePermission } from '../../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import { planGuardContracts } from '../../../core/plans/planGuard';
import {
  generatePayrollHandler,
  generatePayrollForceHandler,
  listPayrollsHandler,
  listAllPayrollsHandler,
  getPayrollHandler,
  getPayrollReceiptHandler,
  getPayrollReceiptsHistoryHandler,
  getPayrollReceiptsAsyncJobHandler,
  getPayrollReceiptsHandler,
  postPayrollReceiptsBulkHandler,
  replacePayrollHandler,
  closePayrollHandler,
  updatePayrollItemsHandler,
  generatePayrollContractsHandler,
  getPayrollContractWarningsHandler,
  ensurePayrollPrecheckContractsHandler,
} from './payroll.controller';
import { hideWorkerPrivateFields } from '../../../core/middleware/fieldPermission';

/** Plan guard necesita `contract_type` en body (categoría laboral). */
function mergeLaboralContractTypeForPlan(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const b =
    req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? (req.body as Record<string, unknown>)
      : {};
  req.body = { ...b, contract_type: 'laboral_indefinido' };
  next();
}

/**
 * Router for project-scoped payroll endpoints.
 * Mount at /projects
 */
export const projectPayrollRouter = Router();

projectPayrollRouter.get(
  '/:projectId/payroll/contract-warnings',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canView'),
  hideWorkerPrivateFields,
  getPayrollContractWarningsHandler
);
projectPayrollRouter.post(
  '/:projectId/payroll/ensure-contracts',
  authenticateUser,
  attachOrganizationId,
  mergeLaboralContractTypeForPlan,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardContracts,
  requirePermission('payroll', 'canCreate'),
  requirePermission('contracts', 'canCreate'),
  ensurePayrollPrecheckContractsHandler
);
projectPayrollRouter.post(
  '/:projectId/payroll/generate',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canCreate'),
  hideWorkerPrivateFields,
  generatePayrollHandler
);
projectPayrollRouter.post(
  '/:projectId/payroll/replace',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canEdit'),
  hideWorkerPrivateFields,
  replacePayrollHandler
);
projectPayrollRouter.get(
  '/:projectId/payroll',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canView'),
  hideWorkerPrivateFields,
  listPayrollsHandler
);

/**
 * Router for payroll-level endpoints.
 * Mount at /payroll
 */
export const payrollRouter = Router();

payrollRouter.get(
  '',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canView'),
  hideWorkerPrivateFields,
  listAllPayrollsHandler
);
payrollRouter.get(
  '/',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canView'),
  hideWorkerPrivateFields,
  listAllPayrollsHandler
);
payrollRouter.post(
  '/generate/force',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canCreate'),
  hideWorkerPrivateFields,
  generatePayrollForceHandler
);
payrollRouter.post(
  '/:id/receipts/bulk',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canEdit'),
  postPayrollReceiptsBulkHandler
);
payrollRouter.get(
  '/:id/receipts/history',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canView'),
  getPayrollReceiptsHistoryHandler
);
payrollRouter.get(
  '/:id/receipts/async/:jobId',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canView'),
  getPayrollReceiptsAsyncJobHandler
);
payrollRouter.get(
  '/:id/receipts',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canView'),
  getPayrollReceiptsHandler
);
payrollRouter.get(
  '/:id/receipt/:workerId',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canView'),
  getPayrollReceiptHandler
);
payrollRouter.post(
  '/:id/generate-contracts',
  authenticateUser,
  attachOrganizationId,
  mergeLaboralContractTypeForPlan,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardContracts,
  requirePermission('payroll', 'canEdit'),
  requirePermission('contracts', 'canCreate'),
  generatePayrollContractsHandler
);
payrollRouter.get(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canView'),
  hideWorkerPrivateFields,
  getPayrollHandler
);
payrollRouter.patch(
  '/:id/items',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canEdit'),
  hideWorkerPrivateFields,
  updatePayrollItemsHandler
);
payrollRouter.post(
  '/:id/close',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('payroll', 'canEdit'),
  hideWorkerPrivateFields,
  closePayrollHandler
);
