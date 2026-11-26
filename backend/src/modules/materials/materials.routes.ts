/**
 * Materials Catalog Routes
 * GET /materials/search?q=cemento (autocompletado de pedidos)
 *
 * Plan: ensureOrganizationPlan + ensureActiveSubscription + RBAC (sin planGuard de módulo).
 */

import { Router } from 'express';
import { authenticateUser } from '../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../core/organizations/organization.middleware';
import { requirePermission } from '../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../core/plans/ensureActiveSubscription';
import {
  materialsOverviewHandler,
  searchMaterialsHandler,
} from './materials.controller';

const router = Router();

router.get(
  '/overview',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('orders', 'canView'),
  materialsOverviewHandler
);

router.get(
  '/search',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('materials', 'canView'),
  searchMaterialsHandler
);

export const materialsRoutes = router;
