/**
 * Rutas para el motor legal de cláusulas dinámicas
 */

import { Router } from 'express';
import { getLegalOptions, getLegalVariables } from '../controllers/legal.controller';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import { planGuardContracts } from '../../../core/plans/planGuard';
import { requirePermission } from '../../../core/middleware/requirePermission';

const router = Router();

/**
 * GET /legal/options
 * Query: contractType (required), clientType (optional)
 * Retorna cláusulas disponibles con estado OBL/REC/COND/OPC
 */
router.get(
  '/options',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardContracts,
  requirePermission('contracts', 'canView'),
  getLegalOptions
);

/**
 * GET /legal/variables
 * Query: clauseCode (required)
 * Retorna variables {{var}} detectadas en la cláusula
 */
router.get(
  '/variables',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('contracts', 'canView'),
  getLegalVariables
);

export const legalRoutes = router;
