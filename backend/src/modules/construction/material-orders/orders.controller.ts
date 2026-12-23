/**
 * Material Orders Controller
 * Handles HTTP requests for material orders (project-level).
 */

import { Request, Response } from 'express';
import {
  listOrdersForProject,
  createOrderMulti,
  getOrderById,
  updateOrderStatus,
  registerPurchase,
  addOrderInvoice,
  deleteOrder,
} from './orders.service';
import { saveFile, buildStoredUrl } from '../../../core/storage/localStorage.service';
import { detectUploadKind } from '../../../core/storage/fileTypes';
import {
  validateCreateOrderPayload,
  validateOrderStatusPayload,
} from './orders.validation';
import { logAppError } from '../../../core/logging/logger';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

/**
 * GET /projects/:projectId/orders
 * Lists all material orders for a project.
 */
export async function listOrdersForProjectHandler(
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
    const orders = await listOrdersForProject(projectId, organizationId);

    if (orders === null) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.json({ orders });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('OrdersController.list', error, {
      projectId: req.params.projectId,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al listar órdenes',
      message,
    });
  }
}

/**
 * POST /projects/:projectId/orders
 * Creates a new material order for a project.
 */
export async function createOrderHandler(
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
    const validation = validateCreateOrderPayload(req.body);
    if (!validation.ok) {
      res.status(400).json({
        error: 'Validation error',
        message: validation.message,
      });
      return;
    }

    const order = await createOrderMulti(
      projectId,
      req.user!.id,
      organizationId,
      { items: validation.items, notes: validation.notes }
    );

    if (!order) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.status(201).json(order);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('OrdersController.create', error, {
      projectId: req.params.projectId,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al crear orden',
      message,
    });
  }
}

/**
 * GET /orders/:id
 * Gets a single order by ID with full details.
 */
export async function getOrderHandler(req: Request, res: Response): Promise<void> {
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
    const order = await getOrderById(id, organizationId);

    if (!order) {
      res.status(404).json({
        error: 'Not found',
        message: 'Pedido no encontrado',
      });
      return;
    }

    res.json(order);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('OrdersController.get', error, {
      orderId: req.params.id,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al obtener pedido',
      message,
    });
  }
}

/**
 * PATCH /orders/:id/status
 * Actualiza el estado del pedido (informativo: pending / approved / invoiced libremente).
 * status = purchased: delega en registerPurchase (totalAmount, factura, proveedor).
 */
export async function updateOrderStatusHandler(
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
    const validation = validateOrderStatusPayload(req.body);
    if (!validation.ok) {
      res.status(400).json({
        error: 'Validation error',
        message: validation.message,
      });
      return;
    }

    if (validation.status === 'purchased') {
      let invoiceUrl: string | null =
        validation.invoiceFile || validation.invoiceUrl || null;

      if (!invoiceUrl && validation.invoiceBase64) {
        const buffer = Buffer.from(validation.invoiceBase64, 'base64');
        if (buffer.length > 10 * 1024 * 1024) {
          res.status(400).json({
            error: 'Validation error',
            message: 'El PDF no debe superar 10MB',
          });
          return;
        }
        if (detectUploadKind(buffer) !== 'pdf') {
          res.status(400).json({
            error: 'Validation error',
            message: 'El archivo debe ser un PDF',
          });
          return;
        }
        const fileName = `${organizationId}/orders-invoices/${id}/${Date.now()}.pdf`;
        const { error: uploadError } = await saveFile('contracts', fileName, buffer, {
          upsert: false,
        });

        if (uploadError) {
          logAppError('OrdersController.purchaseInvoiceUpload', uploadError, {
            orderId: id,
            organizationId,
            userId: req.user?.id,
          });
          res.status(500).json({
            error: 'Error al subir factura',
            message: uploadError.message,
          });
          return;
        }

        invoiceUrl = buildStoredUrl('contracts', fileName);
      }

      const result = await registerPurchase(
        id,
        organizationId,
        validation.totalAmount!,
        invoiceUrl,
        validation.supplierId
      );

      if (result && 'error' in result) {
        res.status(400).json({
          error: 'Validation error',
          message: result.error,
        });
        return;
      }

      if (!result) {
        res.status(404).json({
          error: 'Not found',
          message: 'Orden no encontrada',
        });
        return;
      }

      res.json(result);
      return;
    }

    const order = await updateOrderStatus(
      id,
      organizationId,
      validation.status
    );

    if (!order) {
      res.status(404).json({
        error: 'Not found',
        message: 'Orden no encontrada',
      });
      return;
    }

    if (order && 'error' in order) {
      res.status(400).json({
        error: 'Validation error',
        message: order.error,
      });
      return;
    }

    res.json(order);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('OrdersController.updateStatus', error, {
      orderId: req.params.id,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al actualizar estado',
      message,
    });
  }
}

/**
 * DELETE /orders/:id
 * Deletes an order. Only allowed for pending orders.
 */
export async function deleteOrderHandler(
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
    const result = await deleteOrder(id, organizationId);

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Pedido no encontrado',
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

    res.status(204).send();
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('OrdersController.delete', error, {
      orderId: req.params.id,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al eliminar pedido',
      message,
    });
  }
}

/**
 * POST /orders/:id/invoice
 * Añade una fila en order_invoices. Requiere MaterialPurchase. Estado → invoiced si aún no lo está.
 */
export async function addOrderInvoiceHandler(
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
    const body = req.body as {
      supplierId?: string;
      totalAmount?: number | string;
      invoiceFileUrl?: string;
      invoiceFile?: string;
      invoiceBase64?: string;
    };

    const supplierId = body.supplierId?.trim() ?? '';
    if (!supplierId) {
      res.status(400).json({
        error: 'Validation error',
        message: 'supplierId es requerido',
      });
      return;
    }

    const rawAmount = body.totalAmount;
    if (rawAmount === undefined || rawAmount === null) {
      res.status(400).json({
        error: 'Validation error',
        message: 'totalAmount es requerido',
      });
      return;
    }
    const totalAmount =
      typeof rawAmount === 'string' ? parseFloat(rawAmount) : rawAmount;
    if (typeof totalAmount !== 'number' || Number.isNaN(totalAmount) || totalAmount <= 0) {
      res.status(400).json({
        error: 'Validation error',
        message: 'totalAmount debe ser mayor que 0',
      });
      return;
    }

    let invoiceUrl: string | null =
      body.invoiceFileUrl?.trim() || body.invoiceFile?.trim() || null;

    if (!invoiceUrl && body.invoiceBase64?.trim()) {
      const buffer = Buffer.from(body.invoiceBase64.trim(), 'base64');
      if (buffer.length > 10 * 1024 * 1024) {
        res.status(400).json({
          error: 'Validation error',
          message: 'El PDF no debe superar 10MB',
        });
        return;
      }
      if (detectUploadKind(buffer) !== 'pdf') {
        res.status(400).json({
          error: 'Validation error',
          message: 'El archivo debe ser un PDF',
        });
        return;
      }
      const fileName = `${organizationId}/orders-invoices/${id}/${Date.now()}.pdf`;
      const { error: uploadError } = await saveFile('contracts', fileName, buffer, {
        upsert: false,
      });

      if (uploadError) {
        logAppError('OrdersController.addInvoiceUpload', uploadError, {
          orderId: id,
          organizationId,
          userId: req.user?.id,
        });
        res.status(500).json({
          error: 'Error al subir factura',
          message: uploadError.message,
        });
        return;
      }

      invoiceUrl = buildStoredUrl('contracts', fileName);
    }

    const result = await addOrderInvoice(id, organizationId, {
      supplierId,
      totalAmount,
      invoiceFileUrl: invoiceUrl,
    });

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Orden no encontrada',
      });
      return;
    }

    if (result && 'error' in result) {
      res.status(400).json({
        error: 'Validation error',
        message: result.error,
      });
      return;
    }

    res.status(201).json(result);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('OrdersController.addInvoice', error, {
      orderId: req.params.id,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al registrar factura',
      message,
    });
  }
}
