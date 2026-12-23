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
import {
  hideWorkerPrivateFields,
  rejectFieldsWithout,
  WORKER_PRIVATE_FIELDS,
} from '../../../core/middleware/fieldPermission';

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
  hideWorkerPrivateFields,
  listWorkersHandler
);
projectWorkersRouter.get(
  '/:projectId/workers/available',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canView'),
  hideWorkerPrivateFields,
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
  hideWorkerPrivateFields,
  createWorkerHandler
);
projectWorkersRouter.post(
  '/:projectId/workers/:workerId',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canEdit'),
  hideWorkerPrivateFields,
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
  hideWorkerPrivateFields,
  listAllWorkersHandler
);

workersRouter.get(
  '/:id/contracts',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('contracts', 'canView'),
  listWorkerContractsHandler
);
workersRouter.post(
  '/:id/contracts/:contractId/signed',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('worker_documents', 'canEdit'),
  uploadSignedWorkerContractHandler
);
workersRouter.get(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canView'),
  hideWorkerPrivateFields,
  getWorkerHandler
);
workersRouter.post(
  '/:id/documents',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('worker_documents', 'canEdit'),
  upsertWorkerDocumentHandler
);
workersRouter.patch(
  '/:id',
  authenticateUser,
  attachOrganizationId,
  ensureOrganizationPlan,
  ensureActiveSubscription,
  requirePermission('workers', 'canEdit'),
  rejectFieldsWithout('worker_documents', 'canEdit', WORKER_PRIVATE_FIELDS),
  hideWorkerPrivateFields,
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
