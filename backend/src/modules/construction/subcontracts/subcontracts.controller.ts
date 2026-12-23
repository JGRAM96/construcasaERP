/**
 * Subcontracts Controller
 * HTTP handlers for construction subcontracts and payments.
 */

import { Request, Response } from 'express';
import {
  listSubcontracts,
  createSubcontract,
  getSubcontractById,
  updateSubcontract,
  deleteSubcontract,
  addPayment,
  deletePayment,
} from './subcontracts.service';
import { isApiError, sendApiError } from '../../../core/http/apiError';
import { generateSubcontractReceipt } from './subcontractReceipt.service';
import { mapSubcontractPaymentTypeFromApi } from '../../../mappers/subcontract.mapper';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

/**
 * GET /projects/:projectId/subcontracts
 */
export async function listSubcontractsHandler(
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
    const list = await listSubcontracts(projectId, organizationId);

    if (list === null) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.json({ subcontracts: list });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SubcontractsController] list:', message);
    res.status(500).json({
      error: 'Error al listar subcontratos',
      message,
    });
  }
}

/**
 * POST /projects/:projectId/subcontracts
 */
export async function createSubcontractHandler(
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
    const body = req.body as { name?: string; totalAmount?: number | string };

    if (!body.name?.trim()) {
      res.status(400).json({
        error: 'Validation error',
        message: 'name es requerido',
      });
      return;
    }

    if (body.totalAmount === undefined || body.totalAmount === null) {
      res.status(400).json({
        error: 'Validation error',
        message: 'totalAmount es requerido',
      });
      return;
    }

    const subcontract = await createSubcontract(projectId, organizationId, {
      name: body.name.trim(),
      totalAmount: body.totalAmount,
    });

    if (!subcontract) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.status(201).json(subcontract);
  } catch (error) {
    if (isApiError(error)) {
      sendApiError(res, error);
      return;
    }
    const message = getReadableErrorMessage(error);
    console.error('[SubcontractsController] create:', message);
    res.status(500).json({
      error: 'Error al crear subcontrato',
      message,
    });
  }
}

/**
 * GET /subcontracts/:id
 */
export async function getSubcontractHandler(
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

    const { id } = req.params;
    const subcontract = await getSubcontractById(id, organizationId);

    if (!subcontract) {
      res.status(404).json({
        error: 'Not found',
        message: 'Subcontrato no encontrado',
      });
      return;
    }

    res.json(subcontract);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SubcontractsController] get:', message);
    res.status(500).json({
      error: 'Error al obtener subcontrato',
      message,
    });
  }
}

/**
 * PATCH /subcontracts/:id
 */
export async function updateSubcontractHandler(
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

    const { id } = req.params;
    const body = req.body as {
      name?: string;
      totalAmount?: number | string;
      status?: string;
    };

    const validStatuses = ['active', 'completed', 'cancelled'];
    if (body.status !== undefined && !validStatuses.includes(body.status)) {
      res.status(400).json({
        error: 'Validation error',
        message: 'status debe ser active, completed o cancelled',
      });
      return;
    }

    const subcontract = await updateSubcontract(id, organizationId, {
      name: body.name,
      totalAmount: body.totalAmount,
      status: body.status as 'active' | 'completed' | 'cancelled' | undefined,
    });

    if (!subcontract) {
      res.status(404).json({
        error: 'Not found',
        message: 'Subcontrato no encontrado',
      });
      return;
    }

    res.json(subcontract);
  } catch (error) {
    if (isApiError(error)) {
      sendApiError(res, error);
      return;
    }
    const message = getReadableErrorMessage(error);
    console.error('[SubcontractsController] update:', message);
    res.status(500).json({
      error: 'Error al actualizar subcontrato',
      message,
    });
  }
}

/**
 * DELETE /subcontracts/:id
 */
export async function deleteSubcontractHandler(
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

    const { id } = req.params;
    const result = await deleteSubcontract(id, organizationId);

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Subcontrato no encontrado',
      });
      return;
    }

    res.json(result);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SubcontractsController] delete:', message);
    res.status(500).json({
      error: 'Error al eliminar subcontrato',
      message,
    });
  }
}

/**
 * POST /subcontracts/:id/payments/:paymentId/receipt
 * Genera PDF de recibo, lo guarda en disco y actualiza el pago.
 */
export async function generateSubcontractReceiptHandler(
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

    const { paymentId } = req.params;

    const result = await generateSubcontractReceipt(paymentId, organizationId);

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Pago no encontrado',
      });
      return;
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="recibo-subcontrato-${paymentId.slice(0, 8)}.pdf"`
    );
    res.setHeader('X-Pdf-Url', result.pdfUrl);
    res.setHeader('X-Pdf-Path', result.pdfUrl);
    res.send(result.pdfBuffer);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SubcontractsController] generate receipt:', message);
    res.status(500).json({
      error: 'Error al generar recibo de pago',
      message,
    });
  }
}

/**
 * POST /subcontracts/:id/payments
 */
export async function addPaymentHandler(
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

    const { id: subcontractId } = req.params;
    const body = req.body as {
      amount?: number | string;
      type?: string;
      date?: string;
    };

    if (body.amount === undefined || body.amount === null) {
      res.status(400).json({
        error: 'Validation error',
        message: 'amount es requerido',
      });
      return;
    }

    if (!body.type?.trim()) {
      res.status(400).json({
        error: 'Validation error',
        message: 'type es requerido (anticipo, avance, finiquito)',
      });
      return;
    }

    if (!body.date?.trim()) {
      res.status(400).json({
        error: 'Validation error',
        message: 'date es requerido (formato YYYY-MM-DD)',
      });
      return;
    }

    const inputType = body.type;
    const mappedType = mapSubcontractPaymentTypeFromApi(String(inputType));

    if (!mappedType) {
      res.status(400).json({
        error: 'Invalid payment type',
        received: inputType,
      });
      return;
    }

    const payment = await addPayment(subcontractId, organizationId, {
      amount: body.amount,
      type: mappedType,
      date: body.date.trim(),
    });

    if (!payment) {
      res.status(404).json({
        error: 'Not found',
        message: 'Subcontrato no encontrado',
      });
      return;
    }

    res.status(201).json(payment);
  } catch (error) {
    if (isApiError(error)) {
      sendApiError(res, error);
      return;
    }
    const message = getReadableErrorMessage(error);
    console.error('[SubcontractsController] addPayment:', message);
    res.status(500).json({
      error: 'Error al agregar pago',
      message,
    });
  }
}

/**
 * DELETE /subcontracts/:subcontractId/payments/:paymentId
 */
export async function deletePaymentHandler(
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

    const { paymentId } = req.params;
    const result = await deletePayment(paymentId, organizationId);

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Pago no encontrado',
      });
      return;
    }

    res.json(result);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SubcontractsController] deletePayment:', message);
    res.status(500).json({
      error: 'Error al eliminar pago',
      message,
    });
  }
}
