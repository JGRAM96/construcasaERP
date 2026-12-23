/**
 * Payroll Controller
 * HTTP handlers for construction payroll.
 */

import { isRbacEnforced } from '../../../core/config/internalMode';
import { Request, Response } from 'express';
import {
  generatePayroll,
  EMPTY_PAYROLL_WARNING,
  listPayrollsForProject,
  listAllPayrollsForOrganization,
  getPayrollById,
  replacePayroll,
  closePayroll,
  updatePayrollItems,
} from './payroll.service';
import {
  generatePayrollReceipt,
  generatePayrollReceiptsPdf,
  generatePayrollReceiptsForItems,
  getPayrollCombinedPdfJobPollResult,
  isPayrollCombinedPdfQueueRejected,
  isPayrollCombinedPdfQueued,
  listPayrollReceiptsHistory,
} from '../../payroll/services/payrollReceipt.service';
import { normalizeWeekStartInput } from '../../../mappers/payroll.mapper';
import { getPayrollContractWarnings } from './payrollContractWarnings.service';
import {
  generatePayrollContractsFromTemplate,
  ensureContractsForAttendanceWorkers,
  runAutoGenerateContractsAfterPayroll,
} from './payrollContractBulk.service';
import { findRolePermissionWithOrgFallback } from '../../permissions/permissions.service';
import { prisma } from '../../../core/db/prisma';
import { isAccountAdminRole } from '../../../core/organizations/accountRole';
import { PayrollLedgerInconsistencyError } from './payrollLedgerSync';
import { logAppError, logAppInfo } from '../../../core/logging/logger';
import { validatePayrollItemsPayload } from './payrollItems.validation';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

/** Respuesta 409 para inconsistencia nómina / ledger; retorna true si ya se respondió. */
function respondPayrollLedgerInconsistency(
  res: Response,
  error: unknown
): boolean {
  if (error instanceof PayrollLedgerInconsistencyError) {
    res.status(409).json({
      error: 'Inconsistencia ledger',
      message: error.message,
    });
    return true;
  }
  return false;
}

function normalizeRoleForPerm(role: string | undefined): string {
  const raw = (role ?? '').trim();
  if (isAccountAdminRole(raw)) return 'admin';
  return raw.toLowerCase();
}

/** Alineado con RBAC de contratos para generación automática interna. */
async function memberCanCreateContracts(
  role: string | undefined,
  organizationId: string | undefined
): Promise<boolean> {
  if (!isRbacEnforced()) {
    return true;
  }
  const row = await findRolePermissionWithOrgFallback(
    normalizeRoleForPerm(role),
    'contracts',
    organizationId
  );
  return row?.canCreate === true;
}

/**
 * GET /projects/:projectId/payroll/contract-warnings?weekStart=YYYY-MM-DD
 */
export async function getPayrollContractWarningsHandler(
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
    const weekStart = normalizeWeekStartInput(
      typeof req.query.weekStart === 'string' ? req.query.weekStart : undefined
    );
    if (!weekStart) {
      res.status(400).json({
        error: 'Validation error',
        message: 'Query weekStart (YYYY-MM-DD) es requerido',
      });
      return;
    }

    const data = await getPayrollContractWarnings(
      projectId,
      organizationId,
      weekStart
    );
    if (data === null) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado o semana inválida',
      });
      return;
    }

    res.json(data);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[PayrollController] Error contract-warnings:', message);
    res.status(500).json({
      error: 'Error al evaluar contratos',
      message,
    });
  }
}

/**
 * POST /projects/:projectId/payroll/ensure-contracts
 * Body: { weekStart, templateId } — genera contratos para trabajadores de la semana (asistencia).
 */
export async function ensurePayrollPrecheckContractsHandler(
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

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'No autorizado', message: 'Usuario no autenticado' });
      return;
    }

    const { projectId } = req.params;
    const body = req.body as { weekStart?: string; templateId?: string };
    const weekStart = normalizeWeekStartInput(body.weekStart);
    const templateId =
      typeof body.templateId === 'string'
        ? body.templateId.trim()
        : body.templateId != null
          ? String(body.templateId).trim()
          : '';

    if (!weekStart || !templateId) {
      res.status(400).json({
        error: 'Validation error',
        message: 'Se requieren weekStart (YYYY-MM-DD) y templateId',
      });
      return;
    }

    const out = await ensureContractsForAttendanceWorkers({
      projectId,
      organizationId,
      weekStart,
      templateId,
      userId,
      userEmail: req.user?.email ?? '',
    });

    if (!out.ok) {
      const status =
        out.error === 'INVALID_WEEK'
          ? 400
          : 404;
      res.status(status).json({
        error: 'Not found',
        message: out.message,
      });
      return;
    }

    res.json(out.result);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[PayrollController] Error ensure-contracts:', message);
    res.status(500).json({
      error: 'Error al generar contratos',
      message,
    });
  }
}

/**
 * POST /projects/:projectId/payroll/generate
 */
export async function generatePayrollHandler(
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
      weekStart?: string;
      autoGenerateContracts?: boolean;
      contractTemplateId?: string;
    };
    const weekStart = body.weekStart?.trim();

    if (!weekStart) {
      res.status(400).json({
        error: 'Validation error',
        message: 'weekStart is required (YYYY-MM-DD)',
      });
      return;
    }

    const result = await generatePayroll(projectId, organizationId, weekStart);

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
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

    let payload: Record<string, unknown> = { ...result };
    if (body.autoGenerateContracts === true && req.user?.id) {
      if (
        'created' in result &&
        (result as { created?: boolean }).created === true
      ) {
        const can = await memberCanCreateContracts(
          req.role as string | undefined,
          req.organizationId
        );
        if (can) {
          const autoContracts = await runAutoGenerateContractsAfterPayroll({
            payrollId: (result as { id: string }).id,
            organizationId,
            userId: req.user.id,
            userEmail: req.user.email,
            contractTemplateId: body.contractTemplateId,
          });
          payload = { ...payload, autoContracts };
        } else {
          payload = {
            ...payload,
            autoContracts: { ran: false, reason: 'no_contract_permission' },
          };
        }
      } else {
        payload = {
          ...payload,
          autoContracts: { ran: false, reason: 'payroll_not_new' },
        };
      }
    }

    logAppInfo('PayrollController.generate', 'Payroll generation completed', {
      payrollId: (result as { id?: string }).id ?? null,
      projectId,
      organizationId,
      userId: req.user?.id,
      weekStart,
      forced: false,
      created: (result as { created?: boolean }).created ?? null,
      autoGenerateContracts: body.autoGenerateContracts === true,
    });

    res.status(201).json(payload);
  } catch (error) {
    if (respondPayrollLedgerInconsistency(res, error)) return;
    const message = getReadableErrorMessage(error);
    if (message === EMPTY_PAYROLL_WARNING) {
      res.status(409).json({
        error: EMPTY_PAYROLL_WARNING,
        message: EMPTY_PAYROLL_WARNING,
      });
      return;
    }
    logAppError('PayrollController.generate', error, {
      projectId: req.params.projectId,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al generar nómina',
      message,
    });
  }
}

/**
 * POST /payroll/generate/force
 * Body: { projectId, weekStart } — same generation as POST /projects/:id/payroll/generate but allows empty / $0 payroll after explicit confirmation.
 */
export async function generatePayrollForceHandler(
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
      projectId?: string;
      weekStart?: string;
      autoGenerateContracts?: boolean;
      contractTemplateId?: string;
    };
    const projectId = body.projectId?.trim();
    const weekStart = body.weekStart?.trim();

    if (!projectId || !weekStart) {
      res.status(400).json({
        error: 'Validation error',
        message: 'projectId and weekStart are required (weekStart: YYYY-MM-DD)',
      });
      return;
    }

    const result = await generatePayroll(projectId, organizationId, weekStart, {
      force: true,
    });

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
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

    let payload: Record<string, unknown> = { ...result };
    if (body.autoGenerateContracts === true && req.user?.id) {
      if (
        'created' in result &&
        (result as { created?: boolean }).created === true
      ) {
        const can = await memberCanCreateContracts(
          req.role as string | undefined,
          req.organizationId
        );
        if (can) {
          const autoContracts = await runAutoGenerateContractsAfterPayroll({
            payrollId: (result as { id: string }).id,
            organizationId,
            userId: req.user.id,
            userEmail: req.user.email,
            contractTemplateId: body.contractTemplateId,
          });
          payload = { ...payload, autoContracts };
        } else {
          payload = {
            ...payload,
            autoContracts: { ran: false, reason: 'no_contract_permission' },
          };
        }
      } else {
        payload = {
          ...payload,
          autoContracts: { ran: false, reason: 'payroll_not_new' },
        };
      }
    }

    logAppInfo('PayrollController.generate', 'Payroll generation completed', {
      payrollId: (result as { id?: string }).id ?? null,
      projectId,
      organizationId,
      userId: req.user?.id,
      weekStart,
      forced: true,
      created: (result as { created?: boolean }).created ?? null,
      autoGenerateContracts: body.autoGenerateContracts === true,
    });

    res.status(201).json(payload);
  } catch (error) {
    if (respondPayrollLedgerInconsistency(res, error)) return;
    const message = getReadableErrorMessage(error);
    logAppError('PayrollController.generate', error, {
      projectId: (req.body as { projectId?: string } | undefined)?.projectId ?? null,
      organizationId: req.organizationId,
      userId: req.user?.id,
      forced: true,
    });
    res.status(500).json({
      error: 'Error al generar nómina',
      message,
    });
  }
}

/**
 * GET /payroll
 * Lists all payrolls for the organization.
 */
export async function listAllPayrollsHandler(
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

    const payrolls = await listAllPayrollsForOrganization(organizationId);
    res.json({ payrolls });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[PayrollController] Error listing payrolls:', message);
    res.status(500).json({
      error: 'Error al listar nóminas',
      message,
    });
  }
}

/**
 * GET /projects/:projectId/payroll
 */
export async function listPayrollsHandler(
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
    const payrolls = await listPayrollsForProject(projectId, organizationId);

    if (payrolls === null) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto no encontrado',
      });
      return;
    }

    res.json({ payrolls });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[PayrollController] Error listing payrolls:', message);
    res.status(500).json({
      error: 'Error al listar nóminas',
      message,
    });
  }
}

/**
 * GET /payroll/:id/receipt/:workerId
 * Returns payroll receipt PDF for a worker.
 */
export async function getPayrollReceiptHandler(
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

    const { id: payrollId, workerId } = req.params;

    const pdfBuffer = await generatePayrollReceipt(
      payrollId,
      workerId,
      organizationId
    );

    if (!pdfBuffer) {
      res.status(404).json({
        error: 'Not found',
        message: 'Nómina o trabajador no encontrado',
      });
      return;
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="recibo-nomina-${workerId}.pdf"`
    );
    res.send(pdfBuffer);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[PayrollController] Error generating receipt:', message);
    res.status(500).json({
      error: 'Error al generar recibo',
      message,
    });
  }
}

/**
 * POST /payroll/:id/receipts/bulk
 * Returns single PDF containing receipts for selected payroll items.
 * Body: { payrollItemIds: string[] }
 */
export async function postPayrollReceiptsBulkHandler(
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

    const { id: payrollId } = req.params;
    const body = req.body as { payrollItemIds?: string[] };
    const payrollItemIds = Array.isArray(body.payrollItemIds)
      ? body.payrollItemIds.filter((id): id is string => typeof id === 'string' && id.trim() !== '')
      : [];

    if (payrollItemIds.length === 0) {
      res.status(400).json({
        error: 'Validation error',
        message: 'payrollItemIds is required and must be a non-empty array',
      });
      return;
    }

    const result = await generatePayrollReceiptsForItems(
      payrollId,
      payrollItemIds,
      organizationId
    );

    if (isPayrollCombinedPdfQueued(result)) {
      res.status(202).json({
        status: result.status,
        message: result.message,
        jobId: result.jobId,
      });
      return;
    }

    if (isPayrollCombinedPdfQueueRejected(result)) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      res.status(503).json({
        code: 'PAYROLL_PDF_QUEUE_FULL',
        message: result.message,
        retryAfterSeconds: result.retryAfterSeconds,
      });
      return;
    }

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Nómina no encontrada o items no válidos',
      });
      return;
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="recibos-nomina-${payrollId.slice(0, 8)}.pdf"`
    );
    res.send(result);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('PayrollController.bulkReceipts', error, {
      payrollId: req.params.id,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al generar recibos',
      message,
    });
  }
}

/**
 * GET /payroll/:id/receipts/history
 * Lista recibos persistidos (PDF en storage) para trazabilidad.
 */
export async function getPayrollReceiptsHistoryHandler(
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

    const { id: payrollId } = req.params;
    const rows = await listPayrollReceiptsHistory(payrollId, organizationId);
    res.json({
      receipts: rows.map((r) => ({
        id: r.id,
        payrollId: r.payrollId,
        payrollItemId: r.payrollItemId,
        workerId: r.workerId,
        workerName: r.worker?.name ?? null,
        pdfPath: r.pdfPath,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('PayrollController.receiptHistory', error, {
      payrollId: req.params.id,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al listar historial de recibos',
      message,
    });
  }
}

/**
 * GET /payroll/:id/receipts/async/:jobId
 * Descarga el PDF cuando el job asíncrono terminó; 202 si sigue en proceso.
 */
export async function getPayrollReceiptsAsyncJobHandler(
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

    const { id: payrollId, jobId } = req.params;
    const poll = getPayrollCombinedPdfJobPollResult(
      jobId,
      payrollId,
      organizationId
    );

    switch (poll.kind) {
      case 'notFound':
        res.status(404).json({
          error: 'Not found',
          message: 'Job no encontrado o expirado',
        });
        return;
      case 'pending':
        res.status(202).json({
          status: 'processing',
          message: 'Payroll PDF is being generated',
        });
        return;
      case 'failed':
        res.status(500).json({
          error: 'Error al generar PDF',
          message: poll.message,
        });
        return;
      case 'ready':
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `inline; filename="recibos-nomina-${payrollId.slice(0, 8)}.pdf"`
        );
        res.send(poll.pdfBuffer);
        return;
      default:
        res.status(500).json({ error: 'Unexpected state' });
    }
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('PayrollController.receiptsAsyncJob', error, {
      payrollId: req.params.id,
      jobId: req.params.jobId,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al obtener PDF',
      message,
    });
  }
}

/**
 * GET /payroll/:id/receipts
 * Returns single PDF containing all receipts (one per worker).
 */
export async function getPayrollReceiptsHandler(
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

    const { id: payrollId } = req.params;

    const result = await generatePayrollReceiptsPdf(payrollId, organizationId);

    if (isPayrollCombinedPdfQueued(result)) {
      res.status(202).json({
        status: result.status,
        message: result.message,
        jobId: result.jobId,
      });
      return;
    }

    if (isPayrollCombinedPdfQueueRejected(result)) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      res.status(503).json({
        code: 'PAYROLL_PDF_QUEUE_FULL',
        message: result.message,
        retryAfterSeconds: result.retryAfterSeconds,
      });
      return;
    }

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Nómina no encontrada o sin items',
      });
      return;
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="recibos-nomina-${payrollId.slice(0, 8)}.pdf"`
    );
    res.send(result);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('PayrollController.receiptsPdf', error, {
      payrollId: req.params.id,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al generar recibo de nóminas',
      message,
    });
  }
}

/**
 * GET /payroll/:id
 */
export async function getPayrollHandler(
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
    const payroll = await getPayrollById(id, organizationId);

    if (!payroll) {
      res.status(404).json({
        error: 'Not found',
        message: 'Nómina no encontrada',
      });
      return;
    }

    res.json(payroll);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[PayrollController] Error getting payroll:', message);
    res.status(500).json({
      error: 'Error al obtener nómina',
      message,
    });
  }
}

/**
 * POST /projects/:projectId/payroll/replace
 * Deletes payroll, items, financial movements; regenerates.
 */
export async function replacePayrollHandler(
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
    const body = req.body as { payrollId?: string };
    const payrollId = body.payrollId?.trim();

    if (!payrollId) {
      res.status(400).json({
        error: 'Validation error',
        message: 'payrollId is required',
      });
      return;
    }

    const result = await replacePayroll(projectId, payrollId, organizationId);

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Proyecto o nómina no encontrado',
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

    logAppInfo('PayrollController.replace', 'Payroll replacement completed', {
      payrollId,
      newPayrollId: (result as { id?: string }).id ?? null,
      projectId,
      organizationId,
      userId: req.user?.id,
    });

    res.status(200).json(result);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('PayrollController.replace', error, {
      payrollId: (req.body as { payrollId?: string } | undefined)?.payrollId ?? null,
      projectId: req.params.projectId,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al reemplazar nómina',
      message,
    });
  }
}

/**
 * PATCH /payroll/:id/items
 * Updates payroll items manually (daysWorked, bonus, discount, infonavit, imss, notes, …).
 */
export async function updatePayrollItemsHandler(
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
    const validation = validatePayrollItemsPayload(req.body);
    if (!validation.ok) {
      res.status(400).json({
        error: 'Validation error',
        message: validation.message,
      });
      return;
    }

    const { items: validItems, overrideWorkerData } = validation;
    const changedByUserId = req.user?.id;
    if (overrideWorkerData && validation.hasLegalFields && !changedByUserId) {
      res.status(400).json({
        error: 'Validation error',
        message:
          'overrideWorkerData requiere sesión de usuario para auditar cambios en RFC/CURP/NSS',
      });
      return;
    }

    logAppInfo('PayrollController.updateItems', 'Payroll item update requested', {
      payrollId: id,
      organizationId,
      userId: changedByUserId,
      itemsCount: validItems.length,
      overrideWorkerData,
    });

    const result = await updatePayrollItems(id, organizationId, validItems, {
      overrideWorkerData,
      changedBy: changedByUserId,
    });

    if (!result) {
      res.status(404).json({
        error: 'Not found',
        message: 'Nómina no encontrada',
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

    res.json(result);
  } catch (error) {
    if (respondPayrollLedgerInconsistency(res, error)) return;
    const message = getReadableErrorMessage(error);
    logAppError('PayrollController.updateItems', error, {
      payrollId: req.params.id,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al actualizar items de nómina',
      message,
    });
  }
}

/**
 * POST /payroll/:id/generate-contracts
 * Body: { templateId } — genera contrato desde plantilla para cada trabajador de la nómina
 * que aún no tenga historial (misma obra + plantilla).
 */
export async function generatePayrollContractsHandler(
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

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'No autorizado', message: 'Usuario no autenticado' });
      return;
    }

    const { id: payrollId } = req.params;
    const body = req.body as { templateId?: string };
    const templateId =
      typeof body.templateId === 'string'
        ? body.templateId.trim()
        : body.templateId != null
          ? String(body.templateId).trim()
          : '';

    if (!templateId) {
      res.status(400).json({
        error: 'Validation error',
        message: 'templateId es requerido',
      });
      return;
    }

    const out = await generatePayrollContractsFromTemplate({
      payrollId,
      organizationId,
      templateId,
      userId,
      userEmail: req.user?.email ?? '',
    });

    if (!out.ok) {
      res.status(404).json({
        error: 'Not found',
        message: out.message,
      });
      return;
    }

    logAppInfo('PayrollController.generateContracts', 'Payroll contracts generation completed', {
      payrollId,
      organizationId,
      userId,
      templateId,
    });

    res.json(out.result);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('PayrollController.generateContracts', error, {
      payrollId: req.params.id,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al generar contratos',
      message,
    });
  }
}

/**
 * POST /payroll/:id/close
 * Sets payroll status to closed.
 */
export async function closePayrollHandler(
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
    const body = (req.body ?? {}) as {
      autoGenerateContracts?: boolean;
      contractTemplateId?: string;
    };
    const payroll = await closePayroll(id, organizationId);

    if (!payroll) {
      res.status(404).json({
        error: 'Not found',
        message: 'Nómina no encontrada',
      });
      return;
    }

    let payload: Record<string, unknown> = { ...payroll };
    if (body.autoGenerateContracts === true && req.user?.id) {
      if (payroll.alreadyClosed === true) {
        payload = {
          ...payload,
          autoContracts: { ran: false, reason: 'already_closed' },
        };
      } else {
        const can = await memberCanCreateContracts(
          req.role as string | undefined,
          req.organizationId
        );
        if (can) {
          const autoContracts = await runAutoGenerateContractsAfterPayroll({
            payrollId: payroll.id,
            organizationId,
            userId: req.user.id,
            userEmail: req.user.email,
            contractTemplateId: body.contractTemplateId,
          });
          payload = { ...payload, autoContracts };
        } else {
          payload = {
            ...payload,
            autoContracts: { ran: false, reason: 'no_contract_permission' },
          };
        }
      }
    }

    logAppInfo('PayrollController.close', 'Payroll close completed', {
      payrollId: payroll.id,
      organizationId,
      userId: req.user?.id,
      alreadyClosed: payroll.alreadyClosed === true,
      autoGenerateContracts: body.autoGenerateContracts === true,
    });

    res.json(payload);
  } catch (error) {
    if (respondPayrollLedgerInconsistency(res, error)) return;
    const message = getReadableErrorMessage(error);
    logAppError('PayrollController.close', error, {
      payrollId: req.params.id,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al cerrar nómina',
      message,
    });
  }
}
