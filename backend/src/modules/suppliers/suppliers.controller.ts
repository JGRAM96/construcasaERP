/**
 * Suppliers Controller
 * Handles HTTP requests for suppliers.
 */

import { Request, Response } from 'express';
import {
  listSuppliersForOrganization,
  listSuppliersPurchaseOverview,
  createSupplier,
  getSupplierById,
  updateSupplier,
  deleteSupplier,
  CreateSupplierInput,
  UpdateSupplierInput,
} from './suppliers.service';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

/**
 * GET /suppliers
 * Lists all suppliers for the user's organization.
 */
export async function listSuppliersHandler(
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

    const suppliers = await listSuppliersForOrganization(organizationId);
    res.json({ suppliers });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SuppliersController] Error listing:', message);
    res.status(500).json({
      error: 'Error al listar proveedores',
      message,
    });
  }
}

/**
 * GET /suppliers/overview
 * Proveedores con facturas/compras vinculadas y agrupación por obra.
 */
export async function suppliersOverviewHandler(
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

    const data = await listSuppliersPurchaseOverview(organizationId);
    res.json(data);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SuppliersController] Error overview:', message);
    res.status(500).json({
      error: 'Error al cargar vista de proveedores',
      message,
    });
  }
}

/**
 * POST /suppliers
 * Creates a new supplier in the user's organization.
 */
export async function createSupplierHandler(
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

    const body = req.body as Partial<CreateSupplierInput>;
    const name = body.name?.trim();
    if (!name) {
      res.status(400).json({
        error: 'Validation error',
        message: 'name is required',
      });
      return;
    }

    const input: CreateSupplierInput = {
      name,
      contactName: body.contactName,
      phone: body.phone,
      email: body.email,
      address: body.address,
      notes: body.notes,
    };

    const supplier = await createSupplier(organizationId, input);
    res.status(201).json(supplier);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SuppliersController] Error creating:', message);
    res.status(500).json({
      error: 'Error al crear proveedor',
      message,
    });
  }
}

/**
 * PATCH /suppliers/:id
 * Updates a supplier if it belongs to the user's organization.
 */
export async function patchSupplierHandler(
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
    const body = req.body as Partial<UpdateSupplierInput>;

    const input: UpdateSupplierInput = {};
    if (body.name !== undefined) input.name = body.name;
    if (body.contactName !== undefined) input.contactName = body.contactName;
    if (body.phone !== undefined) input.phone = body.phone;
    if (body.email !== undefined) input.email = body.email;
    if (body.address !== undefined) input.address = body.address;
    if (body.notes !== undefined) input.notes = body.notes;

    const supplier = await updateSupplier(id, organizationId, input);

    if (!supplier) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proveedor no encontrado',
      });
      return;
    }

    res.json(supplier);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SuppliersController] Error updating:', message);
    res.status(500).json({
      error: 'Error al actualizar proveedor',
      message,
    });
  }
}

/**
 * DELETE /suppliers/:id
 * Deletes a supplier if it belongs to the user's organization.
 */
export async function deleteSupplierHandler(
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
    const deleted = await deleteSupplier(id, organizationId);

    if (!deleted) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proveedor no encontrado',
      });
      return;
    }

    res.status(204).send();
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[SuppliersController] Error deleting:', message);
    res.status(500).json({
      error: 'Error al eliminar proveedor',
      message,
    });
  }
}
