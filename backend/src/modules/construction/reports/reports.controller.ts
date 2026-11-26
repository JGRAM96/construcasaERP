/**
 * Reports Controller
 * HTTP handlers for construction project reports.
 */

import { Request, Response } from 'express';
import {
  getFinancialSummary,
  getOrganizationFinancialDashboard,
  getWeeklySummary,
} from './reports.service';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

/**
 * GET /projects/:id/financial-summary
 * Returns financial summary for a project (budget, costs by type, margin).
 */
export async function getFinancialSummaryHandler(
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

    const { id: projectId } = req.params;
    const summary = await getFinancialSummary(projectId, organizationId);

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
    console.error('[ReportsController] Error getting financial summary:', message);
    res.status(500).json({
      error: 'Error al obtener resumen financiero',
      message,
    });
  }
}

/**
 * GET /reports/financial-dashboard
 * Resumen financiero agregado de todas las obras de la organización.
 */
export async function getOrganizationFinancialDashboardHandler(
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

    const dashboard = await getOrganizationFinancialDashboard(organizationId);
    if (!dashboard) {
      res.status(404).json({
        error: 'Not found',
        message: 'No se pudo obtener el dashboard',
      });
      return;
    }

    res.json(dashboard);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[ReportsController] Error getting organization financial dashboard:', message);
    res.status(500).json({
      error: 'Error al obtener dashboard financiero',
      message,
    });
  }
}

/**
 * GET /reports/weekly-summary?weekStart=YYYY-MM-DD
 * Corte semanal: nómina agregada, pagos proveedor pendientes, pedidos pendientes.
 */
export async function getWeeklySummaryHandler(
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

    const weekStart =
      typeof req.query.weekStart === 'string' ? req.query.weekStart : undefined;

    const summary = await getWeeklySummary(organizationId, weekStart);
    if (!summary) {
      res.status(400).json({
        error: 'Validation error',
        message: 'Semana no válida',
      });
      return;
    }

    res.json(summary);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[ReportsController] Error weekly-summary:', message);
    res.status(500).json({
      error: 'Error al obtener corte semanal',
      message,
    });
  }
}
