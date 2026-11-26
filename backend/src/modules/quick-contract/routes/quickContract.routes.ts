/**
 * Rutas para Contrato Rápido (Modo 1)
 */

import { Router } from 'express';
import {
  getQuickContractForm,
  previewQuickContract,
  generateQuickContract,
} from '../controllers/quickContract.controller';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import { planGuardQuickContract } from '../../../core/plans/planGuard';

const router = Router();

router.get(
  '/form',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  getQuickContractForm
);

router.post(
  '/preview',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardQuickContract,
  previewQuickContract
);

router.post(
  '/generate',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardQuickContract,
  generateQuickContract
);

export const quickContractRoutes = router;
