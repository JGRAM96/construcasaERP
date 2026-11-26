/**
 * Subcontracts Routes
 * Mount at /projects and /subcontracts
 */

import { Router } from 'express';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { requirePermission } from '../../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import { planGuardSubcontractAccess } from '../../../core/plans/planGuard';
import {
  listSubcontractsHandler,
  createSubcontractHandler,
  getSubcontractHandler,
  updateSubcontractHandler,
  deleteSubcontractHandler,
  addPaymentHandler,
  deletePaymentHandler,
  generateSubcontractReceiptHandler,
} from './subcontracts.controller';

export const projectSubcontractsRouter = Router();

projectSubcontractsRouter.get(
  '/:projectId/subcontracts',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardSubcontractAccess,
  requirePermission('subcontracts', 'canView'),
  listSubcontractsHandler
);

projectSubcontractsRouter.post(
  '/:projectId/subcontracts',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardSubcontractAccess,
  requirePermission('subcontracts', 'canCreate'),
  createSubcontractHandler
);

export const subcontractsRouter = Router();

subcontractsRouter.get(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardSubcontractAccess,
  requirePermission('subcontracts', 'canView'),
  getSubcontractHandler
);

subcontractsRouter.patch(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardSubcontractAccess,
  requirePermission('subcontracts', 'canEdit'),
  updateSubcontractHandler
);

subcontractsRouter.delete(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardSubcontractAccess,
  requirePermission('subcontracts', 'canDelete'),
  deleteSubcontractHandler
);

subcontractsRouter.post(
  '/:id/payments/:paymentId/receipt',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardSubcontractAccess,
  requirePermission('subcontracts', 'canApprove'),
  generateSubcontractReceiptHandler
);

subcontractsRouter.post(
  '/:id/payments',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardSubcontractAccess,
  requirePermission('subcontracts', 'canApprove'),
  addPaymentHandler
);

subcontractsRouter.delete(
  '/:id/payments/:paymentId',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardSubcontractAccess,
  requirePermission('subcontracts', 'canApprove'),
  deletePaymentHandler
);
