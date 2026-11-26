/**
 * Generaci?n masiva de contratos desde plantilla para todos los trabajadores de una n?mina.
 * Omite trabajadores que ya tienen registro en `worker_contracts` para la misma obra y plantilla.
 */

import { prisma } from '../../../core/db/prisma';
import { getPayrollWeekRange } from '../../../mappers/payroll.mapper';
import { getAttendanceForProject } from '../attendance/attendance.service';
import {
  generateCustomTemplateContract,
  ContractFromTemplateError,
} from '../../contracts/services/contractFromTemplateGeneration.service';

export type PayrollContractBulkRowFailure = {
  workerId: string;
  workerName: string;
  missing?: string[];
  message: string;
};

export type PayrollContractBulkResult = {
  successCount: number;
  skippedCount: number;
  failed: PayrollContractBulkRowFailure[];
};

export async function generatePayrollContractsFromTemplate(params: {
  payrollId: string;
  organizationId: string;
  templateId: string;
  userId: string;
  userEmail?: string;
}): Promise<
  | { ok: true; result: PayrollContractBulkResult }
  | { ok: false; error: 'PAYROLL_NOT_FOUND' | 'TEMPLATE_NOT_FOUND'; message: string }
> {
  const { payrollId, organizationId, templateId, userId, userEmail = '' } = params;

  const payroll = await prisma.payroll.findFirst({
    where: {
      id: payrollId,
      project: { organizationId },
    },
    include: {
      items: {
        include: {
          worker: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!payroll) {
    return {
      ok: false,
      error: 'PAYROLL_NOT_FOUND',
      message: 'N?mina no encontrada',
    };
  }

  const template = await prisma.contractTemplateCustom.findFirst({
    where: { id: templateId, organizationId, type: 'contract' },
    select: { id: true },
  });
  if (!template) {
    return {
      ok: false,
      error: 'TEMPLATE_NOT_FOUND',
      message: 'Plantilla no encontrada o no es de tipo contrato',
    };
  }

  const projectId = payroll.projectId;
  const uniqueWorkers = new Map<string, string>();
  for (const item of payroll.items) {
    if (!uniqueWorkers.has(item.workerId)) {
      uniqueWorkers.set(item.workerId, item.worker?.name ?? item.workerId);
    }
  }

  const result: PayrollContractBulkResult = {
    successCount: 0,
    skippedCount: 0,
    failed: [],
  };

  const workerIds = [...uniqueWorkers.keys()].sort((a, b) =>
    (uniqueWorkers.get(a) ?? a).localeCompare(uniqueWorkers.get(b) ?? b, 'es')
  );

  for (const workerId of workerIds) {
    const workerName = uniqueWorkers.get(workerId) ?? workerId;

    const existing = await prisma.workerContract.findFirst({
      where: {
        workerId,
        projectId,
        templateId,
      },
      select: { id: true },
    });
    if (existing) {
      result.skippedCount += 1;
      continue;
    }

    try {
      await generateCustomTemplateContract({
        organizationId,
        userId,
        userEmail,
        templateId,
        workerId,
        projectId,
        source: 'payroll_bulk',
        payrollId,
      });
      result.successCount += 1;
    } catch (e) {
      if (e instanceof ContractFromTemplateError) {
        result.failed.push({
          workerId,
          workerName,
          message: e.message,
        });
        continue;
      }
      result.failed.push({
        workerId,
        workerName,
        message: e instanceof Error ? e.message : 'Error al generar contrato',
      });
    }
  }

  return { ok: true, result };
}

/**
 * Genera contratos desde plantilla para trabajadores de la obra en la semana (asistencia),
 * sin tener n?mina a?n. Misma omisi?n que el bulk con n?mina si ya existe worker_contract
 * para obra + plantilla.
 */
export async function ensureContractsForAttendanceWorkers(params: {
  projectId: string;
  organizationId: string;
  weekStart: string;
  templateId: string;
  userId: string;
  userEmail?: string;
}): Promise<
  | { ok: true; result: PayrollContractBulkResult }
  | {
      ok: false;
      error:
        | 'PROJECT_NOT_FOUND'
        | 'ATTENDANCE_FAILED'
        | 'TEMPLATE_NOT_FOUND'
        | 'INVALID_WEEK';
      message: string;
    }
> {
  const { projectId, organizationId, weekStart, templateId, userId, userEmail = '' } =
    params;

  const range = getPayrollWeekRange(weekStart);
  if (!range) {
    return { ok: false, error: 'INVALID_WEEK', message: 'Semana inv?lida' };
  }

  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true },
  });
  if (!project) {
    return {
      ok: false,
      error: 'PROJECT_NOT_FOUND',
      message: 'Proyecto no encontrado',
    };
  }

  const attendanceResult = await getAttendanceForProject(
    projectId,
    organizationId,
    weekStart
  );
  if (!attendanceResult) {
    return {
      ok: false,
      error: 'ATTENDANCE_FAILED',
      message: 'No se pudo cargar asistencia',
    };
  }

  const tpl = await prisma.contractTemplateCustom.findFirst({
    where: { id: templateId, organizationId, type: 'contract' },
    select: { id: true },
  });
  if (!tpl) {
    return {
      ok: false,
      error: 'TEMPLATE_NOT_FOUND',
      message: 'Plantilla no encontrada o no es de tipo contrato',
    };
  }

  const uniqueWorkers = new Map<string, string>();
  for (const r of attendanceResult.records) {
    if (!uniqueWorkers.has(r.workerId)) {
      uniqueWorkers.set(r.workerId, r.worker?.name ?? r.workerId);
    }
  }

  const result: PayrollContractBulkResult = {
    successCount: 0,
    skippedCount: 0,
    failed: [],
  };

  const workerIds = [...uniqueWorkers.keys()].sort((a, b) =>
    (uniqueWorkers.get(a) ?? a).localeCompare(uniqueWorkers.get(b) ?? b, 'es')
  );

  for (const workerId of workerIds) {
    const workerName = uniqueWorkers.get(workerId) ?? workerId;

    const existing = await prisma.workerContract.findFirst({
      where: {
        workerId,
        projectId,
        templateId,
      },
      select: { id: true },
    });
    if (existing) {
      result.skippedCount += 1;
      continue;
    }

    try {
      await generateCustomTemplateContract({
        organizationId,
        userId,
        userEmail,
        templateId,
        workerId,
        projectId,
        source: 'payroll_precheck',
      });
      result.successCount += 1;
    } catch (e) {
      if (e instanceof ContractFromTemplateError) {
        result.failed.push({
          workerId,
          workerName,
          message: e.message,
        });
        continue;
      }
      result.failed.push({
        workerId,
        workerName,
        message: e instanceof Error ? e.message : 'Error al generar contrato',
      });
    }
  }

  return { ok: true, result };
}

/** Primera plantilla tipo `contract` de la organizaci?n (m?s reciente por `createdAt`). */
export async function getDefaultContractTemplateIdForOrg(
  organizationId: string
): Promise<string | null> {
  const t = await prisma.contractTemplateCustom.findFirst({
    where: { organizationId, type: 'contract' },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  return t?.id ?? null;
}

export type AutoPayrollContractsOutcome =
  | {
      ran: true;
      templateId: string;
      successCount: number;
      skippedCount: number;
      failed: PayrollContractBulkRowFailure[];
    }
  | { ran: false; reason: 'no_template' | 'payroll_not_found' | 'template_invalid' }
  | {
      ran: false;
      reason: 'bulk_error';
      message: string;
    };

/**
 * Generaci?n masiva tras n?mina: usa `contractTemplateId` o la primera plantilla contract de la org.
 * Omite si no hay plantilla o si el bulk falla a nivel n?mina/plantilla.
 */
export async function runAutoGenerateContractsAfterPayroll(params: {
  payrollId: string;
  organizationId: string;
  userId: string;
  userEmail?: string;
  contractTemplateId?: string | null;
}): Promise<AutoPayrollContractsOutcome> {
  const {
    payrollId,
    organizationId,
    userId,
    userEmail = '',
    contractTemplateId: explicitId,
  } = params;

  let templateId = explicitId?.trim() || null;
  if (!templateId) {
    templateId = await getDefaultContractTemplateIdForOrg(organizationId);
  }
  if (!templateId) {
    return { ran: false, reason: 'no_template' };
  }

  const out = await generatePayrollContractsFromTemplate({
    payrollId,
    organizationId,
    templateId,
    userId,
    userEmail,
  });

  if (!out.ok) {
    if (out.error === 'PAYROLL_NOT_FOUND') {
      return { ran: false, reason: 'payroll_not_found' };
    }
    if (out.error === 'TEMPLATE_NOT_FOUND') {
      return { ran: false, reason: 'template_invalid' };
    }
    return {
      ran: false,
      reason: 'bulk_error',
      message: out.message,
    };
  }

  const { result } = out;
  return {
    ran: true,
    templateId,
    successCount: result.successCount,
    skippedCount: result.skippedCount,
    failed: result.failed,
  };
}
