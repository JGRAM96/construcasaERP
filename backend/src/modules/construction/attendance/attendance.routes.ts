/**
 * Attendance Routes
 * Endpoints for worker attendance (project-scoped).
 */

import { Router } from 'express';
import { authenticateUser } from '../../../core/auth/auth.middleware';
import { attachOrganizationId } from '../../../core/organizations/organization.middleware';
import { ensureOrganizationPlan } from '../../../core/plans/ensureUserPlan';
import { ensureActiveSubscription } from '../../../core/plans/ensureActiveSubscription';
import { requirePermission } from '../../../core/middleware/requirePermission';
import {
  getAttendanceHandler,
  upsertAttendanceHandler,
} from './attendance.controller';

/**
 * Router for project-scoped attendance endpoints.
 * Mount at /projects
 */
export const projectAttendanceRouter = Router();

projectAttendanceRouter.get(
  '/:projectId/attendance',
  authenticateUser,
  attachOrganizationId,
  requirePermission('attendance', 'canView'),
  getAttendanceHandler
);
projectAttendanceRouter.put(
  '/:projectId/attendance',
  authenticateUser,
  attachOrganizationId,
  requirePermission('attendance', 'canEdit'),
  ensureOrganizationPlan,
  ensureActiveSubscription,
  upsertAttendanceHandler
);
