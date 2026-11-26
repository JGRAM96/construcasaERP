/**
 * Rutas de facturación (Stripe).
 * Checkout: sin requirePermission; solo autenticación + org + plan context (estado, no 402).
 */

import { Router } from "express";
import { authenticateUser } from "../../core/auth/auth.middleware";
import { attachOrganizationId } from "../../core/organizations/organization.middleware";
import { ensureOrganizationPlan } from "../../core/plans/ensureUserPlan";
import {
  confirmSessionHandler,
  createCheckoutSessionHandler,
  createPortalSessionHandler,
  updateSubscriptionHandler,
} from "./billing.controller";

export const billingRoutes = Router();

billingRoutes.get(
  "/confirm-session",
  authenticateUser,
  attachOrganizationId,
  confirmSessionHandler
);

billingRoutes.post(
  "/create-checkout-session",
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  createCheckoutSessionHandler
);

billingRoutes.post(
  "/create-portal-session",
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  createPortalSessionHandler
);

billingRoutes.post(
  "/update-subscription",
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  updateSubscriptionHandler
);
