/**
 * Attendance Controller
 * HTTP handlers for worker attendance (project-scoped).
 */

import { Request, Response } from 'express';
import {
  getAttendanceForProject,
  saveAttendance,
  verifyAttendanceScopeForUser,
} from './attendance.service';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

/**
 * GET /projects/:projectId/attendance?weekStart=YYYY-MM-DD
 */
export async function getAttendanceHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message:
          'Debes pertenecer a una organización. Envía X-Organization-Id o únete a una organización.',
      });
      return;
    }

    const { projectId } = req.params;
    const actorUserId = String(req.user?.id ?? '').trim();
    const role = req.role;
    if (!actorUserId) {
      res.status(401).json({
        error: 'No autorizado',
        message: 'Usuario no autenticado',
      });
      return;
    }
    const hasScope = await verifyAttendanceScopeForUser(
      projectId,
      organizationId,
      actorUserId,
      role
    );
    if (!hasScope) {
      res.status(403).json({
        error: 'Forbidden',
        message:
          'No tienes acceso a la asistencia de esta obra. Solo el residente asignado o un administrador pueden acceder.',
      });
      return;
    }
    const weekStartRaw = (req.query.weekStart as string)?.trim();

    if (!weekStartRaw) {
      res.status(400).json({
        error: 'Validation error',
        message: 'weekStart query parameter is required (YYYY-MM-DD)',
      });
      return;
    }

    if (isNaN(new Date(weekStartRaw + 'T12:00:00').getTime())) {
      res.status(400).json({
        error: 'Validation error',
        message: 'weekStart must be a valid date (YYYY-MM-DD)',
      });
      return;
    }

    const result = await getAttendanceForProject(
      projectId,
      organizationId,
      weekStartRaw
    );

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.json(result);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[AttendanceController] Error getting attendance:', message);
    res.status(500).json({
      error: 'Error al obtener asistencia',
      message,
    });
  }
}

/**
 * PUT /projects/:projectId/attendance
 * Body: { weekStart, records: [{ workerId, mon, tue, wed, thu, fri, sat }] }
 */
export async function upsertAttendanceHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message:
          'Debes pertenecer a una organización. Envía X-Organization-Id o únete a una organización.',
      });
      return;
    }

    const { projectId } = req.params;
    const actorUserId = String(req.user?.id ?? '').trim();
    const role = req.role;
    if (!actorUserId) {
      res.status(401).json({
        error: 'No autorizado',
        message: 'Usuario no autenticado',
      });
      return;
    }
    const hasScope = await verifyAttendanceScopeForUser(
      projectId,
      organizationId,
      actorUserId,
      role
    );
    if (!hasScope) {
      res.status(403).json({
        error: 'Forbidden',
        message:
          'No tienes acceso a la asistencia de esta obra. Solo el residente asignado o un administrador pueden editar.',
      });
      return;
    }
    const body = req.body as {
      weekStart?: string;
      records?: Array<{
        workerId?: string;
        mon?: boolean;
        tue?: boolean;
        wed?: boolean;
        thu?: boolean;
        fri?: boolean;
        sat?: boolean;
      }>;
    };

    const weekStartRaw = body.weekStart?.trim();
    if (!weekStartRaw) {
      res.status(400).json({
        error: 'Validation error',
        message: 'weekStart is required (YYYY-MM-DD)',
      });
      return;
    }

    if (isNaN(new Date(weekStartRaw + 'T12:00:00').getTime())) {
      res.status(400).json({
        error: 'Validation error',
        message: 'weekStart must be a valid date (YYYY-MM-DD)',
      });
      return;
    }

    const records = body.records ?? [];
    if (!Array.isArray(records) || records.length === 0) {
      res.status(400).json({
        error: 'Validation error',
        message: 'records array is required and must not be empty',
      });
      return;
    }

    const normalizedRecords = records.map((rec) => ({
      workerId: rec.workerId!,
      mon: rec.mon ?? false,
      tue: rec.tue ?? false,
      wed: rec.wed ?? false,
      thu: rec.thu ?? false,
      fri: rec.fri ?? false,
      sat: rec.sat ?? false,
    }));

    for (const rec of normalizedRecords) {
      if (!rec.workerId.trim()) {
        res.status(400).json({
          error: 'Validation error',
          message: 'Each record must have workerId',
        });
        return;
      }
    }

    const result = await saveAttendance(
      projectId,
      organizationId,
      {
        weekStart: weekStartRaw,
        records: normalizedRecords,
      }
    );

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado o trabajador no pertenece al proyecto',
      });
      return;
    }

    res.json(result);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[AttendanceController] Error upserting attendance:', message);
    res.status(500).json({
      error: 'Error al registrar asistencia',
      message,
    });
  }
}
