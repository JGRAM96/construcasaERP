import { Router } from 'express';
import { authenticateUser } from '../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../core/organizations/organization.middleware';
import { ensureOrganizationPlan } from '../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../core/plans/ensureActiveSubscription';
import { exportOrganizationPdf } from './export.controller';

const router = Router();

/** GET /export/pdf — informe PDF de la organización (cabecera X-Organization-Id o query organizationId) */
router.get(
  '/pdf',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  exportOrganizationPdf
);

export const exportRoutes = router;
