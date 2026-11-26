/**
 * User Routes
 * Endpoints relacionados con el usuario
 */

import { Router } from 'express';
import { getOrganizationPlan } from '../controllers/user.controller';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';

const router = Router();

router.get(
  '/plan',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  getOrganizationPlan
);

export default router;
