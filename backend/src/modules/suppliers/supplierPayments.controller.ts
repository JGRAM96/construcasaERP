/**
 * Pagos a proveedor (supplier_payments).
 */

import { Request, Response } from 'express';
import {
  createSupplierPayment,
  listSupplierPaymentsForOrder,
  getSupplierPaymentById,
} from './supplierPayments.service';
import { generateSupplierPaymentReceiptPdf } from './supplierPaymentReceipt.service';
import { supabase } from '../../core/supabase/client';

function receiptExtensionFromContentType(ct: string | undefined): string {
  const c = (ct ?? '').toLowerCase();
  if (c.includes('pdf')) return 'pdf';
  if (c.includes('jpeg') || c.includes('jpg')) return 'jpg';
  if (c.includes('png')) return 'png';
  if (c.includes('webp')) return 'webp';
  return 'pdf';
}

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

export async function createSupplierPaymentHandler(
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

    const body = req.body as {
      purchaseOrderId?: string;
      supplierId?: string;
      amount?: number | string;
      concept?: string | null;
      paymentDate?: string;
      receiptUrl?: string | null;
      receiptBase64?: string | null;
      receiptContentType?: string | null;
      notes?: string | null;
    };

    if (body.paymentDate === undefined || body.paymentDate === null) {
      res.status(400).json({
        error: 'Validation error',
        message: 'paymentDate es requerida (ISO 8601)',
      });
      return;
    }

    const purchaseOrderId = body.purchaseOrderId?.trim() ?? '';
    let receiptUrl: string | null =
      body.receiptUrl === undefined || body.receiptUrl === null
        ? null
        : String(body.receiptUrl).trim() || null;

    const b64 = body.receiptBase64?.trim();
    if (b64) {
      let buffer: Buffer;
      try {
        buffer = Buffer.from(b64, 'base64');
      } catch {
        res.status(400).json({
          error: 'Validation error',
          message: 'Comprobante: base64 inválido',
        });
        return;
      }
      if (buffer.length > 10 * 1024 * 1024) {
        res.status(400).json({
          error: 'Validation error',
          message: 'El comprobante no debe superar 10MB',
        });
        return;
      }
      const ext = receiptExtensionFromContentType(
        body.receiptContentType ?? undefined
      );
      const contentType =
        body.receiptContentType?.trim() || 'application/pdf';
      const fileName = `${organizationId}/supplier-payment-receipts/${purchaseOrderId}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('contracts')
        .upload(fileName, buffer, {
          contentType,
          upsert: false,
        });
      if (uploadError) {
        console.error(
          '[SupplierPaymentsController] Storage upload failed:',
          uploadError
        );
        res.status(500).json({
          error: 'Error al subir comprobante',
          message: uploadError.message,
        });
        return;
      }
      const { data: urlData } = supabase.storage
        .from('contracts')
        .getPublicUrl(fileName);
      receiptUrl = urlData.publicUrl;
    }

    const result = await createSupplierPayment(organizationId, {
      purchaseOrderId,
      supplierId: body.supplierId ?? '',
      amount: body.amount as number | string,
      concept: body.concept,
      paymentDate: String(body.paymentDate),
      receiptUrl,
      notes: body.notes,
    });

    if (result === null) {
      res.status(404).json({
        error: 'Not found',
        message: 'Pedido no encontrado o no pertenece a la organización',
      });
      return;
    }

    if ('error' in result) {
      res.status(400).json({
        error: 'Validation error',
        message: result.error,
      });
      return;
    }

    res.status(201).json({ payment: result });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SupplierPaymentsController] POST error:', message);
    res.status(500).json({
      error: 'Error al registrar pago',
      message,
    });
  }
}

export async function listSupplierPaymentsHandler(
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

    const purchaseOrderIdRaw = req.query.purchaseOrderId;
    const purchaseOrderId =
      typeof purchaseOrderIdRaw === 'string'
        ? purchaseOrderIdRaw.trim()
        : '';
    if (!purchaseOrderId) {
      res.status(400).json({
        error: 'Validation error',
        message: 'Query purchaseOrderId es requerido',
      });
      return;
    }

    const rows = await listSupplierPaymentsForOrder(
      organizationId,
      purchaseOrderId
    );
    if (rows === null) {
      res.status(404).json({
        error: 'Not found',
        message: 'Pedido no encontrado',
      });
      return;
    }

    res.json({ payments: rows });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SupplierPaymentsController] GET list error:', message);
    res.status(500).json({
      error: 'Error al listar pagos',
      message,
    });
  }
}

/**
 * GET /supplier-payments/:id/receipt
 * PDF del recibo de pago (media carta).
 */
export async function getSupplierPaymentReceiptPdfHandler(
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

    const { id } = req.params;
    const buffer = await generateSupplierPaymentReceiptPdf(id, organizationId);
    if (!buffer) {
      res.status(404).json({
        error: 'Not found',
        message: 'Pago no encontrado',
      });
      return;
    }

    const safeId = id.replace(/[^a-f0-9-]/gi, '').slice(0, 36);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="recibo-pago-proveedor-${safeId || 'pago'}.pdf"`
    );
    res.send(buffer);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SupplierPaymentsController] GET receipt PDF error:', message);
    res.status(500).json({
      error: 'Error al generar recibo',
      message,
    });
  }
}

export async function getSupplierPaymentByIdHandler(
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

    const { id } = req.params;
    const row = await getSupplierPaymentById(organizationId, id);
    if (!row) {
      res.status(404).json({
        error: 'Not found',
        message: 'Pago no encontrado',
      });
      return;
    }

    res.json({ payment: row });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SupplierPaymentsController] GET by id error:', message);
    res.status(500).json({
      error: 'Error al obtener pago',
      message,
    });
  }
}
