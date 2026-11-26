/**
 * Material Orders Routes
 * Endpoints for material orders (project-scoped) and invoice management.
 *
 * Suscripción: `ensureOrganizationPlan` + `ensureActiveSubscription` (Stripe active/trialing).
 * Sin `planGuardFinancialAccess` / `planGuardSubcontractAccess` (política de módulo).
 */

import { Router } from 'express';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { requirePermission } from '../../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import {
  listOrdersForProjectHandler,
  createOrderHandler,
  getOrderHandler,
  updateOrderStatusHandler,
  addOrderInvoiceHandler,
  deleteOrderHandler,
} from './orders.controller';

/**
 * Router for project-scoped order endpoints.
 * Mount at /projects
 * Handles: GET /projects/:projectId/orders, POST /projects/:projectId/orders
 */
export const projectOrdersRouter = Router();

projectOrdersRouter.get(
  '/:projectId/orders',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canView'),
  listOrdersForProjectHandler
);
// RBAC test integration
projectOrdersRouter.post(
  '/:projectId/orders',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canCreate'),
  createOrderHandler
);

/**
 * Router for order-level endpoints.
 * Mount at /orders
 * Handles: GET /orders/:id, PATCH /orders/:id/status, POST /orders/:id/invoice
 */
export const ordersRouter = Router();

ordersRouter.get(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canView'),
  getOrderHandler
);

ordersRouter.delete(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canDelete'),
  deleteOrderHandler
);

// RBAC test integration
ordersRouter.patch(
  '/:id/status',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canApprove'),
  updateOrderStatusHandler
);
ordersRouter.post(
  '/:id/invoice',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canApprove'),
  addOrderInvoiceHandler
);
