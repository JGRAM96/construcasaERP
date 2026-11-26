/**
 * Contract Template Upload Routes
 * POST /contracts/templates/upload - Convert DOCX to HTML, extract variables
 * POST /contracts/templates - Save custom template
 * GET /contracts/templates - List custom templates for organization
 */

import { Router } from 'express';
import {
  uploadTemplate,
  saveTemplate,
  listTemplates,
  getTemplateById,
  updateTemplate,
} from '../controllers/templateUpload.controller';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { requirePermission } from '../../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';

const router = Router();

router.post(
  '/upload',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('contracts', 'canCreate'),
  uploadTemplate
);

router.post(
  '/',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('contracts', 'canCreate'),
  saveTemplate
);

router.get(
  '/',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('contracts', 'canView'),
  listTemplates
);

router.get(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('contracts', 'canView'),
  getTemplateById
);

router.patch(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('contracts', 'canEdit'),
  updateTemplate
);

export const templateUploadRoutes = router;
