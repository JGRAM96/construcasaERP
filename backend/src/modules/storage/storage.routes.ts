/**
 * Rutas de Storage (URLs firmadas).
 */

import { Router } from 'express';
import { authenticateUser } from '../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../core/organizations/organization.middleware';
import { ensureOrganizationPlan } from '../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../core/plans/ensureActiveSubscription';
import { postSignedStorageUrlHandler } from './storage.controller';
import { requireStoredUrlPermission } from '../../core/storage/filePermission';

export const storageRouter = Router();

storageRouter.post(
  '/signed-url',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requireStoredUrlPermission,
  postSignedStorageUrlHandler
);
