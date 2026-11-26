/**
 * Rutas: /supplier-payments
 */

import { Router } from 'express';
import { authenticateUser } from '../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../core/organizations/organization.middleware';
import { requirePermission } from '../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../core/plans/ensureActiveSubscription';
import {
  createSupplierPaymentHandler,
  listSupplierPaymentsHandler,
  getSupplierPaymentReceiptPdfHandler,
  getSupplierPaymentByIdHandler,
} from './supplierPayments.controller';

export const supplierPaymentsRouter = Router();

supplierPaymentsRouter.post(
  '/',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canApprove'),
  createSupplierPaymentHandler
);

supplierPaymentsRouter.get(
  '/',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canView'),
  listSupplierPaymentsHandler
);

supplierPaymentsRouter.get(
  '/:id/receipt',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canView'),
  getSupplierPaymentReceiptPdfHandler
);

supplierPaymentsRouter.get(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canView'),
  getSupplierPaymentByIdHandler
);
