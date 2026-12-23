/**
 * Suppliers Routes
 * Endpoints for supplier management.
 * All routes require authenticateUser and attachOrganizationId.
 */

import { Router } from 'express';
import { authenticateUser } from '../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../core/organizations/organization.middleware';
import { requirePermission } from '../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../core/plans/ensureActiveSubscription';
import {
  listSuppliersHandler,
  suppliersOverviewHandler,
  createSupplierHandler,
  patchSupplierHandler,
  deleteSupplierHandler,
} from './suppliers.controller';


export const suppliersRouter = Router();

suppliersRouter.get(
  '/overview',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canView'),
  suppliersOverviewHandler
);

suppliersRouter.get(
  '/',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canView'),
  listSuppliersHandler
);

suppliersRouter.post(
  '/',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canApprove'),
  createSupplierHandler
);

suppliersRouter.patch(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canApprove'),
  patchSupplierHandler
);

suppliersRouter.delete(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canApprove'),
  deleteSupplierHandler
);
