/**
 * Estimations Controller
 * HTTP handlers for project estimations.
 */

import { Request, Response } from 'express';
import {
  listEstimations,
  createEstimation,
  markEstimationPaid,
} from './estimations.service';
import { isApiError, sendApiError } from '../../../core/http/apiError';
import { withUploadedFile } from '../../suppliers/uploadedFile';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

/**
 * GET /projects/:projectId/estimations
 */
export async function listEstimationsHandler(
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
    const list = await listEstimations(projectId, organizationId);

    if (list === null) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.json({ estimations: list });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[EstimationsController] list:', message);
    res.status(500).json({
      error: 'Error al listar estimaciones',
      message,
    });
  }
}

/**
 * POST /projects/:projectId/estimations
 * Accepts JSON: { amount, estimationDate, pdfBase64? }
 * If pdfBase64 provided, saves it to local storage and sets pdfUrl.
 */
export async function createEstimationHandler(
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
    const body = req.body as {
      amount?: number | string;
      estimationDate?: string;
      pdfBase64?: string;
    };

    const amount = body.amount;
    const estimationDate = body.estimationDate;

    if (amount === undefined || amount === null) {
      res.status(400).json({
        error: 'Validation error',
        message: 'amount es requerido',
      });
      return;
    }

    if (!estimationDate?.trim()) {
      res.status(400).json({
        error: 'Validation error',
        message: 'estimationDate es requerido (formato YYYY-MM-DD)',
      });
      return;
    }

    const estimation = await withUploadedFile(
      body.pdfBase64,
      `${organizationId}/estimations/${projectId}`,
      ['pdf'],
      (file) =>
        createEstimation(projectId, organizationId, {
          amount,
          estimationDate: estimationDate.trim(),
          pdfUrl: file?.url,
        })
    );

    if (!estimation) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.status(201).json(estimation);
  } catch (error) {
    if (isApiError(error)) {
      sendApiError(res, error);
      return;
    }
    const message = getReadableErrorMessage(error);
    console.error('[EstimationsController] create:', message);
    res.status(500).json({
      error: 'Error al crear estimación',
      message,
    });
  }
}

/**
 * POST /projects/:projectId/estimations/:estimationId/mark-paid
 * Marks an estimation as paid and creates a FinancialMovement. Solo admin.
 * Body: { amount: number }
 */
export async function markEstimationPaidHandler(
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

    const { estimationId } = req.params;
    const body = req.body as { amount?: number };

    const amount = body.amount;
    if (amount === undefined || amount === null || typeof amount !== 'number') {
      res.status(400).json({
        error: 'Validation error',
        message: 'amount es requerido y debe ser un número',
      });
      return;
    }
    if (amount <= 0) {
      res.status(400).json({
        error: 'Validation error',
        message: 'amount debe ser mayor a 0',
      });
      return;
    }

    const result = await markEstimationPaid(estimationId, organizationId, amount);

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Estimación no encontrada',
      });
      return;
    }

    res.json(result);
  } catch (error) {
    if (isApiError(error)) {
      sendApiError(res, error);
      return;
    }
    const message = getReadableErrorMessage(error);
    console.error('[EstimationsController] mark-paid:', message);
    res.status(500).json({
      error: 'Error al marcar estimación como cobrada',
      message,
    });
  }
}
