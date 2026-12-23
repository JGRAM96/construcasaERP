/**
 * Workers Controller
 * HTTP handlers for construction workers.
 */

import { Request, Response } from 'express';
import {
  listWorkersForProject,
  listWorkersForOrganizationWithProjects,
  createWorker,
  updateWorker,
  deleteWorker,
  getWorkerById,
  assignWorkerToProject,
  unassignWorkerFromProject,
  listAvailableWorkersForProject,
  upsertWorkerDocument,
  WorkerFileError,
  uploadSignedWorkerContractFile,
} from './workers.service';
import { prisma } from '../../../core/db/prisma';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

/**
 * GET /workers - List all workers in the organization (global list).
 */
export async function listAllWorkersHandler(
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
    const workers = await listWorkersForOrganizationWithProjects(organizationId);
    res.json({ workers });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[WorkersController] Error listing all workers:', message);
    res.status(500).json({
      error: 'Error al listar trabajadores',
      message,
    });
  }
}

/**
 * GET /projects/:projectId/workers
 */
export async function listWorkersHandler(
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
    const workers = await listWorkersForProject(projectId, organizationId);

    if (workers === null) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.json({ workers });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[WorkersController] Error listing workers:', message);
    res.status(500).json({
      error: 'Error al listar trabajadores',
      message,
    });
  }
}

/**
 * POST /projects/:projectId/workers
 */
export async function createWorkerHandler(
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
    const body = req.body as {
      name?: string;
      position?: string;
      role?: string; // legacy: frontend may send "role" instead of "position"
      weeklySalary?: number | string;
      ineUrl?: string;
      rfc?: string;
      curp?: string;
      nss?: string;
      taxCertificateUrl?: string;
      photoUrl?: string;
    };

    const name = body.name?.trim();
    const position = (body.position ?? body.role)?.trim();

    if (!name) {
      res.status(400).json({
        error: 'Validation error',
        message: 'name is required',
      });
      return;
    }

    if (!position) {
      res.status(400).json({
        error: 'Validation error',
        message: 'position is required',
      });
      return;
    }

    const weeklySalary = body.weeklySalary ?? 0;
    const salaryNum =
      typeof weeklySalary === 'string' ? parseFloat(weeklySalary) : weeklySalary;
    if (isNaN(salaryNum) || salaryNum < 0) {
      res.status(400).json({
        error: 'Validation error',
        message: 'weeklySalary must be a non-negative number',
      });
      return;
    }

    const worker = await createWorker(projectId, organizationId, {
      name,
      position,
      weeklySalary: salaryNum,
      ineUrl: body.ineUrl,
      rfc: body.rfc,
      curp: body.curp,
      nss: body.nss,
      taxCertificateUrl: body.taxCertificateUrl,
      photoUrl: body.photoUrl,
    });

    if (!worker) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.status(201).json(worker);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[WorkersController] Error creating worker:', message);
    res.status(500).json({
      error: 'Error al crear trabajador',
      message,
    });
  }
}

/**
 * GET /workers/:id/contracts
 * List contracts associated with the worker.
 */
export async function listWorkerContractsHandler(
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
    const { id: workerId } = req.params;
    const worker = await prisma.worker.findFirst({
      where: { id: workerId, organizationId },
      select: { id: true },
    });
    if (!worker) {
      res.status(404).json({
        error: 'Not found',
        message: 'Trabajador no encontrado',
      });
      return;
    }
    const workerContracts = await prisma.workerContract.findMany({
      where: {
        workerId,
        project: { organizationId },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        project: { select: { id: true, name: true, clientName: true } },
        template: { select: { id: true, name: true } },
      },
    });

    res.json({
      workerContracts: workerContracts.map((r) => ({
        id: r.id,
        workerId: r.workerId,
        projectId: r.projectId,
        projectName: r.project.name,
        templateId: r.templateId,
        templateName: r.template?.name ?? null,
        pdfUrl: r.pdfUrl,
        signedFileUrl: r.signedFileUrl,
        createdAt: r.createdAt,
      })),
    });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[WorkersController] Error listing worker contracts:', message);
    res.status(500).json({
      error: 'Error al listar contratos',
      message,
    });
  }
}

/**
 * POST /workers/:id/contracts/:contractId/signed
 * Sube o reemplaza PDF/imagen del contrato firmado para un registro del historial.
 */
export async function uploadSignedWorkerContractHandler(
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
    const { id: workerId, contractId } = req.params;
    const body = req.body as { fileBase64?: string };
    const b64 = body.fileBase64?.trim();
    if (!b64) {
      res.status(400).json({
        error: 'Validation error',
        message: 'fileBase64 es requerido',
      });
      return;
    }

    let result;
    try {
      result = await uploadSignedWorkerContractFile(
        workerId,
        contractId,
        organizationId,
        b64
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (e instanceof WorkerFileError) {
        res.status(400).json({ error: 'Validation error', message: msg });
        return;
      }
      console.error('[WorkersController] upload signed contract:', e);
      res.status(500).json({
        error: 'Error al subir archivo',
        message: msg,
      });
      return;
    }

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Contrato o trabajador no encontrado',
      });
      return;
    }

    res.status(200).json(result);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[WorkersController] Error uploading signed contract:', message);
    res.status(500).json({
      error: 'Error al subir contrato firmado',
      message,
    });
  }
}

/**
 * GET /workers/:id
 * Worker profile with project assignments.
 */
export async function getWorkerHandler(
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
    const worker = await getWorkerById(id, organizationId);
    if (!worker) {
      res.status(404).json({
        error: 'Not found',
        message: 'Trabajador no encontrado',
      });
      return;
    }
    res.json(worker);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[WorkersController] Error getting worker:', message);
    res.status(500).json({
      error: 'Error al obtener trabajador',
      message,
    });
  }
}

/**
 * PATCH /workers/:id
 */
export async function updateWorkerHandler(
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
    const body = req.body as Record<string, unknown>;
    const input: Record<string, unknown> = {};
    if (body.name !== undefined) input.name = body.name;
    if (body.position !== undefined) input.position = body.position;
    if (body.weeklySalary !== undefined) input.weeklySalary = body.weeklySalary;
    if (body.ineUrl !== undefined) input.ineUrl = body.ineUrl;
    if (body.rfc !== undefined) input.rfc = body.rfc;
    if (body.curp !== undefined) input.curp = body.curp;
    if (body.nss !== undefined) input.nss = body.nss;
    if (body.taxCertificateUrl !== undefined)
      input.taxCertificateUrl = body.taxCertificateUrl;
    if (body.photoUrl !== undefined) input.photoUrl = body.photoUrl;

    const worker = await updateWorker(
      id,
      organizationId,
      input as Parameters<typeof updateWorker>[2]
    );

    if (!worker) {
      res.status(404).json({
        error: 'Not found',
        message: 'Trabajador no encontrado',
      });
      return;
    }

    res.json(worker);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[WorkersController] Error updating worker:', message);
    res.status(500).json({
      error: 'Error al actualizar trabajador',
      message,
    });
  }
}

/**
 * POST /workers/:id/documents
 * Upserts a worker document (RFC, CURP, NSS). Accepts textValue and/or fileBase64.
 */
export async function upsertWorkerDocumentHandler(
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
      documentType?: string;
      textValue?: string;
      fileUrl?: string;
      fileBase64?: string;
    };

    const validTypes = ['rfc', 'curp', 'nss', 'ine'];
    if (!body.documentType || !validTypes.includes(body.documentType)) {
      res.status(400).json({
        error: 'Validation error',
        message: 'documentType must be one of: rfc, curp, nss, ine',
      });
      return;
    }

    const hasData = body.textValue?.trim() || body.fileBase64?.trim() || body.fileUrl?.trim();
    if (!hasData) {
      res.status(400).json({
        error: 'Validation error',
        message: 'textValue, fileUrl, or fileBase64 is required',
      });
      return;
    }

    const fileUrl: string | null = body.fileUrl?.trim() || null;

    let doc;
    try {
      doc = await upsertWorkerDocument(
        id,
        organizationId,
        body.documentType as 'rfc' | 'curp' | 'nss' | 'ine',
        {
          textValue: body.textValue?.trim() ?? null,
          fileUrl,
          fileBase64: body.fileBase64?.trim() || null,
        }
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (e instanceof WorkerFileError) {
        res.status(400).json({
          error: 'Validation error',
          message: msg,
        });
        return;
      }
      console.error('[WorkersController] Storage upload failed:', e);
      res.status(500).json({
        error: 'Error al subir archivo',
        message: msg,
      });
      return;
    }

    if (!doc) {
      res.status(404).json({
        error: 'Not found',
        message: 'Trabajador no encontrado',
      });
      return;
    }

    res.json(doc);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[WorkersController] Error upserting document:', message);
    res.status(500).json({
      error: 'Error al guardar documento',
      message,
    });
  }
}

/**
 * DELETE /workers/:id
 */
export async function deleteWorkerHandler(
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
    const result = await deleteWorker(id, organizationId);

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Trabajador no encontrado',
      });
      return;
    }

    res.status(204).send();
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[WorkersController] Error deleting worker:', message);
    res.status(500).json({
      error: 'Error al eliminar trabajador',
      message,
    });
  }
}

/**
 * GET /projects/:projectId/workers/available - Workers in org not assigned to project.
 */
export async function listAvailableWorkersHandler(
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
    const workers = await listAvailableWorkersForProject(projectId, organizationId);

    if (workers === null) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.json({ workers });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[WorkersController] Error listing available workers:', message);
    res.status(500).json({
      error: 'Error al eliminar trabajador',
      message,
    });
  }
}

/**
 * POST /projects/:projectId/workers/:workerId
 * Assigns an existing worker to the project.
 */
export async function assignWorkerHandler(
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
    const { projectId, workerId } = req.params;
    const worker = await assignWorkerToProject(projectId, workerId, organizationId);
    if (!worker) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto o trabajador no encontrado, o ya está asignado.',
      });
      return;
    }
    res.status(201).json(worker);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[WorkersController] Error assigning worker:', message);
    res.status(500).json({
      error: 'Error al asignar trabajador',
      message,
    });
  }
}

/**
 * DELETE /projects/:projectId/workers/:workerId
 * Removes a worker from the project (unassign).
 */
export async function unassignWorkerHandler(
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
    const { projectId, workerId } = req.params;
    const result = await unassignWorkerFromProject(projectId, workerId, organizationId);
    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto o trabajador no encontrado.',
      });
      return;
    }
    res.status(204).send();
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[WorkersController] Error unassigning worker:', message);
    res.status(500).json({
      error: 'Error al desasignar trabajador',
      message,
    });
  }
}
