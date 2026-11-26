/**
 * Workers Routes
 * Endpoints for construction workers.
 */

import { Router } from 'express';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { requirePermission } from '../../../core/middleware/requirePermission';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import { planGuardWorkerCapacity } from '../../../core/plans/planGuard';
import {
  listWorkersHandler,
  listAllWorkersHandler,
  createWorkerHandler,
  updateWorkerHandler,
  deleteWorkerHandler,
  getWorkerHandler,
  listWorkerContractsHandler,
  uploadSignedWorkerContractHandler,
  assignWorkerHandler,
  unassignWorkerHandler,
  listAvailableWorkersHandler,
  upsertWorkerDocumentHandler,
} from './workers.controller';

/**
 * Router for project-scoped worker endpoints.
 * Mount at /projects
 */
export const projectWorkersRouter = Router();

projectWorkersRouter.get(
  '/:projectId/workers',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canView'),
  listWorkersHandler
);
projectWorkersRouter.get(
  '/:projectId/workers/available',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canView'),
  listAvailableWorkersHandler
);
projectWorkersRouter.post(
  '/:projectId/workers',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  planGuardWorkerCapacity,
  requirePermission('workers', 'canCreate'),
  createWorkerHandler
);
projectWorkersRouter.post(
  '/:projectId/workers/:workerId',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canEdit'),
  assignWorkerHandler
);
projectWorkersRouter.delete(
  '/:projectId/workers/:workerId',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canEdit'),
  unassignWorkerHandler
);

/**
 * Router for worker-level endpoints.
 * Mount at /workers
 */
export const workersRouter = Router();

workersRouter.get(
  '/',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canView'),
  listAllWorkersHandler
);

workersRouter.get(
  '/:id/contracts',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canView'),
  listWorkerContractsHandler
);
workersRouter.post(
  '/:id/contracts/:contractId/signed',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canEdit'),
  uploadSignedWorkerContractHandler
);
workersRouter.get(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canView'),
  getWorkerHandler
);
workersRouter.post(
  '/:id/documents',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canEdit'),
  upsertWorkerDocumentHandler
);
workersRouter.patch(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canEdit'),
  updateWorkerHandler
);
workersRouter.delete(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canDelete'),
  deleteWorkerHandler
);
