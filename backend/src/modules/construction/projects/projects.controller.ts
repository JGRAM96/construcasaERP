/**
 * Projects Controller
 * Handles HTTP requests for construction projects.
 */

import { Request, Response } from 'express';
import {
  getProjectsForOrganization,
  createProject,
  getProjectById,
  updateProject,
  deleteProject,
  getProjectCostSummary,
  getProjectFinancialMovements,
  getProjectCostHistoryByWeek,
  registerProjectIncome,
  CreateProjectInput,
  UpdateProjectInput,
} from './projects.service';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

/**
 * GET /projects
 * Lists all projects for the user's organization.
 */
export async function listProjects(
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

    const projects = await getProjectsForOrganization(organizationId);
    res.json({ projects });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[ProjectsController] Error listing projects:', message);
    res.status(500).json({
      error: 'Error al listar proyectos',
      message,
    });
  }
}

/**
 * POST /projects
 * Creates a new project in the user's organization.
 */
export async function createProjectHandler(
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

    const body = req.body as Partial<CreateProjectInput>;
    const name = body.name?.trim();
    const clientName = body.clientName?.trim();

    if (!name) {
      res.status(400).json({
        error: 'Validation error',
        message: 'name is required',
      });
      return;
    }

    if (!clientName) {
      res.status(400).json({
        error: 'Validation error',
        message: 'clientName is required',
      });
      return;
    }

    const input: CreateProjectInput = {
      name,
      clientName,
      location: body.location,
      budgetAmount: body.budgetAmount ?? 0,
      startDate: body.startDate,
      endDate: body.endDate,
      residentUserId: body.residentUserId,
    };

    const project = await createProject(organizationId, input);
    res.status(201).json(project);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[ProjectsController] Error creating project:', message);
    const status = message.startsWith('residentUserId:') ? 400 : 500;
    res.status(status).json({
      error: status === 400 ? 'Validation error' : 'Error al crear proyecto',
      message,
    });
  }
}

/**
 * GET /projects/:id
 * Gets a single project by ID if it belongs to the user's organization.
 */
export async function getProject(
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
    const project = await getProjectById(id, organizationId);

    if (!project) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.json(project);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[ProjectsController] Error getting project:', message);
    res.status(500).json({
      error: 'Error al obtener proyecto',
      message,
    });
  }
}

/**
 * GET /projects/:projectId/costs
 * Returns cost summary for a project (totalCost, payrollCost, materialCost, subcontractCost).
 */
export async function getProjectCosts(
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
    const summary = await getProjectCostSummary(projectId, organizationId);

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
    console.error('[ProjectsController] Error getting project costs:', message);
    res.status(500).json({
      error: 'Error al obtener costos del proyecto',
      message,
    });
  }
}

/**
 * GET /projects/:projectId/financial-movements
 * Returns financial movements (date, type, subtype, concept, amount) ordered by date DESC.
 */
export async function getFinancialMovementsHandler(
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
    const movements = await getProjectFinancialMovements(projectId, organizationId);

    if (movements === null) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.json({ movements });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[ProjectsController] Error getting financial movements:', message);
    res.status(500).json({
      error: 'Error al obtener movimientos financieros',
      message,
    });
  }
}

/**
 * GET /projects/:projectId/cost-history
 * Costos por semana (nómina, materiales, subcontratos) según ledger.
 */
export async function getCostHistoryHandler(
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
    const history = await getProjectCostHistoryByWeek(projectId, organizationId);

    if (history === null) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.json(history);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[ProjectsController] Error getting cost history:', message);
    res.status(500).json({
      error: 'Error al obtener historial de costos',
      message,
    });
  }
}

/**
 * POST /projects/:projectId/income
 * Registers manual income (anticipo, estimacion). Solo admin.
 */
export async function registerIncomeHandler(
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
    const body = req.body as { amount?: number; subtype?: string; concept?: string };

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

    const subtype = body.subtype;
    if (!subtype || !['anticipo', 'estimacion'].includes(subtype)) {
      res.status(400).json({
        error: 'Validation error',
        message: 'subtype debe ser "anticipo" o "estimacion"',
      });
      return;
    }

    const concept = body.concept;
    if (!concept || typeof concept !== 'string' || !concept.trim()) {
      res.status(400).json({
        error: 'Validation error',
        message: 'concept es requerido',
      });
      return;
    }

    const result = await registerProjectIncome(projectId, organizationId, {
      amount,
      subtype: subtype as 'anticipo' | 'estimacion',
      concept: concept.trim(),
    });

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.status(201).json(result);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[ProjectsController] Error registering income:', message);
    res.status(500).json({
      error: 'Error al registrar ingreso',
      message,
    });
  }
}

/**
 * PATCH /projects/:id
 * Updates a project if it belongs to the user's organization.
 */
export async function patchProject(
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
    const body = req.body as Partial<UpdateProjectInput>;

    const input: UpdateProjectInput = {};
    if (body.name !== undefined) input.name = body.name;
    if (body.clientName !== undefined) input.clientName = body.clientName;
    if (body.location !== undefined) input.location = body.location;
    if (body.latitude !== undefined) input.latitude = body.latitude;
    if (body.longitude !== undefined) input.longitude = body.longitude;
    if (body.budgetAmount !== undefined) input.budgetAmount = body.budgetAmount;
    if (body.startDate !== undefined) input.startDate = body.startDate;
    if (body.endDate !== undefined) input.endDate = body.endDate;
    if (body.status !== undefined) input.status = body.status;
    if (body.residentUserId !== undefined) input.residentUserId = body.residentUserId;
    if (body.contractExtensionAmount !== undefined) input.contractExtensionAmount = body.contractExtensionAmount;
    if (body.contractExtensionDays !== undefined) input.contractExtensionDays = body.contractExtensionDays;

    const project = await updateProject(id, organizationId, input);

    if (!project) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.json(project);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[ProjectsController] Error updating project:', message);
    const status = message.startsWith('residentUserId:') ? 400 : 500;
    res.status(status).json({
      error: status === 400 ? 'Validation error' : 'Error al actualizar proyecto',
      message,
    });
  }
}

/**
 * DELETE /projects/:id
 * Deletes a project and all related records. Protected by RBAC (canDelete).
 */
export async function deleteProjectHandler(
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
    const deleted = await deleteProject(id, organizationId);

    if (!deleted) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.json({ success: true });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[ProjectsController] Error deleting project:', message);
    res.status(500).json({
      error: 'Error al eliminar proyecto',
      message,
    });
  }
}
