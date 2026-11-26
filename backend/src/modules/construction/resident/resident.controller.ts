/**
 * Resident Dashboard Controller
 * GET /projects/:projectId/resident-summary
 */

import { Request, Response } from 'express';
import { getResidentSummary } from './resident.service';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

/**
 * GET /projects/:projectId/resident-summary
 * Returns resident-safe data: project, estimations, alerts, weather.
 */
export async function getResidentSummaryHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Debes pertenecer a una organización.',
      });
      return;
    }

    const { projectId } = req.params;
    const q = req.query['skipWeather'];
    const qStr = Array.isArray(q) ? q[0] : q;
    const skipWeather =
      qStr === '1' ||
      String(qStr ?? '').toLowerCase() === 'true' ||
      String(qStr ?? '').toLowerCase() === 'yes';
    const summary = await getResidentSummary(projectId, organizationId, {
      includeWeather: !skipWeather,
    });

    if (!summary) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.json(summary);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[ResidentController] Error:', message);
    res.status(500).json({
      error: 'Error al obtener resumen',
      message,
    });
  }
}
