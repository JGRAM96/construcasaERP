/**
 * Generación de contrato desde plantilla custom (tipo contract).
 * Usado por POST /contracts/generate-from-template y por nómina (batch).
 */

import type { ContractVariablesSnapshot } from '../../../services/contracts/contractVariableBuilder';
import { buildContractVariables } from '../../../services/contracts/contractVariableBuilder';
import {
  formatDateSpanish,
  formatDateSpanishOrPassthrough,
} from '../../../services/contracts/contractDateFormat';
import { renderTemplate } from '../../../services/contracts/templateEngine';
import { validateTemplateVariables } from '../../../services/contracts/templateValidator';
import { prisma } from '../../../core/db/prisma';
import { recordWorkerContractHistory } from '../../construction/workers/workerContractHistory.service';
import { pdfService } from '../../pdf/services/pdf.service';
import { buildVariableMap } from './contractVariables.service';
import {
  generateSequentialContractId,
  uploadContractPdfToStorage,
} from './contracts.service';
import { logAppInfo, logAppWarn } from '../../../core/logging/logger';

export class ContractFromTemplateError extends Error {
  constructor(
    public readonly code:
      | 'WORKER_NOT_FOUND'
      | 'TEMPLATE_NOT_FOUND'
      | 'SNAPSHOT_ERROR',
    message: string,
    public readonly missing?: string[]
  ) {
    super(message);
    this.name = 'ContractFromTemplateError';
  }
}

/**
 * Contexto de render: notación con puntos (worker.name, dates.start, …) + alias planos
 * vía buildVariableMap para plantillas antiguas (nombre, nombre_obra, …).
 * Fechas en texto largo (es-MX); nombres con fallback si vienen vacíos desde BD.
 */
export function buildTemplateRenderVariables(
  snapshot: ContractVariablesSnapshot,
  custom: Record<string, string>
): Record<string, unknown> {
  const workerName = snapshot.worker.name?.trim() || "NOMBRE DEL TRABAJADOR";
  const positionNorm = snapshot.worker.position?.trim() || "PUESTO DEL TRABAJADOR";
  const projectNameNorm = snapshot.project.name?.trim() || "NOMBRE DE LA OBRA";
  const orgNameNorm = snapshot.organization.name?.trim() || "RAZÓN SOCIAL";

  const customFormatted: Record<string, string> = {};
  for (const [k, v] of Object.entries(custom)) {
    customFormatted[k] = formatDateSpanishOrPassthrough(v);
  }

  const flat = buildVariableMap({
    worker: {
      name: workerName,
      position: positionNorm,
      weeklySalary: snapshot.salary.weekly,
      rfc: snapshot.worker.rfc,
      curp: snapshot.worker.curp,
      nss: snapshot.worker.nss,
    },
    project: {
      id: snapshot.project.id,
      name: projectNameNorm,
      clientName: snapshot.project.clientName,
      location: snapshot.project.location,
    },
    organization: {
      id: snapshot.organization.id,
      name: orgNameNorm,
    },
    custom: customFormatted,
  });

  const d = snapshot.dates;
  const datesTemplate = {
    today: formatDateSpanish(d.today),
    start: d.start ? formatDateSpanish(d.start) : "",
    end: d.end ? formatDateSpanish(d.end) : "",
    projectStart: d.projectStart ? formatDateSpanish(d.projectStart) : "",
    assignmentDate: d.assignmentDate ? formatDateSpanish(d.assignmentDate) : "",
    payrollWeekStart: d.payrollWeekStart ? formatDateSpanish(d.payrollWeekStart) : "",
  };

  const payrollTemplate = snapshot.payroll
    ? {
        ...snapshot.payroll,
        weekStart: formatDateSpanish(snapshot.payroll.weekStart),
        weekEnd: formatDateSpanish(snapshot.payroll.weekEnd),
      }
    : null;

  return {
    worker: {
      ...snapshot.worker,
      name: workerName,
      position: positionNorm,
    },
    project: {
      ...snapshot.project,
      name: projectNameNorm,
    },
    organization: {
      ...snapshot.organization,
      name: orgNameNorm,
    },
    salary: { ...snapshot.salary },
    payroll: payrollTemplate,
    dates: datesTemplate,
    ...flat,
  };
}

export type GenerateCustomTemplateContractParams = {
  organizationId: string;
  userId: string;
  userEmail?: string;
  templateId: string;
  workerId: string;
  projectId: string;
  /** Metadatos en formData del contrato */
  source?: 'worker_profile' | 'payroll_bulk' | 'payroll_precheck';
  payrollId?: string;
};

export type TemplateContractWarnings = {
  missingVariables: string[];
};

export type GeneratedCustomTemplateContract = {
  contract: {
    id: string;
    contractId: string;
    contractType: string;
    pdfPath: string | null;
    createdAt: Date;
  };
  /** Presente si la plantilla referencia variables sin valor en el contexto. */
  warnings?: TemplateContractWarnings;
};

/**
 * Misma lógica que POST /contracts/generate-from-template (PDF + Contract + WorkerContract).
 */
export async function generateCustomTemplateContract(
  params: GenerateCustomTemplateContractParams
): Promise<GeneratedCustomTemplateContract> {
  const {
    organizationId,
    userId,
    userEmail = '',
    templateId,
    workerId,
    projectId,
    source = 'worker_profile',
    payrollId,
  } = params;

  const workerRow = await prisma.worker.findFirst({
    where: { id: workerId, organizationId },
    select: { id: true },
  });
  if (!workerRow) {
    throw new ContractFromTemplateError(
      'WORKER_NOT_FOUND',
      'Trabajador no encontrado'
    );
  }

  const customTemplate = await prisma.contractTemplateCustom.findFirst({
    where: { id: templateId, organizationId, type: 'contract' },
  });
  if (!customTemplate) {
    throw new ContractFromTemplateError(
      'TEMPLATE_NOT_FOUND',
      'Plantilla no encontrada o no es de tipo contrato'
    );
  }

  let snapshot: ContractVariablesSnapshot;
  try {
    snapshot = await buildContractVariables({
      workerId,
      projectId,
      organizationId,
    });
  } catch (err) {
    throw new ContractFromTemplateError(
      'SNAPSHOT_ERROR',
      err instanceof Error
        ? err.message
        : 'El trabajador debe estar asignado a la obra seleccionada.'
    );
  }

  const idempotencyWindowStart = new Date(Date.now() - 10 * 60 * 1000);
  const existingContract = await prisma.contract.findFirst({
    where: {
      organizationId,
      workerId,
      projectId,
      contractType: 'custom_template',
      formData: {
        path: ['templateId'],
        equals: templateId,
      },
      createdAt: {
        gte: idempotencyWindowStart,
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  if (existingContract) {
    logAppInfo('ContractFromTemplate.generate', 'Idempotency hit', {
      workerId,
      projectId,
      templateId,
      organizationId,
      contractId: existingContract.contractId,
    });
    return {
      contract: {
        id: existingContract.id,
        contractId: existingContract.contractId,
        contractType: existingContract.contractType,
        pdfPath: existingContract.pdfPath,
        createdAt: existingContract.createdAt,
      },
    };
  }

  const custom: Record<string, string> = {};
  const variables = buildTemplateRenderVariables(snapshot, custom);
  const validation = validateTemplateVariables(customTemplate.html, variables);
  let warnings: TemplateContractWarnings | undefined;
  if (!validation.valid) {
    warnings = { missingVariables: [...validation.missing] };
    logAppWarn(
      'ContractFromTemplate.generate',
      'Missing template variables; rendering placeholders',
      {
        templateId,
        organizationId,
        missingCount: String(validation.missing.length),
        missingKeys: validation.missing.slice(0, 40).join('|'),
      }
    );
  }

  const filledHtml = renderTemplate(customTemplate.html, variables);
  const newContractId = await generateSequentialContractId(organizationId);
  const pdfBuffer = await pdfService.generateSingleLaborContractPdf(filledHtml, {
    rawHtml: true,
  });

  const pathPrefix = `${organizationId}/${workerId}`;
  const { publicUrl: storageUrl } = await uploadContractPdfToStorage({
    pathPrefix,
    fileName: `${newContractId}.pdf`,
    pdfBuffer,
  });

  await prisma.user.upsert({
    where: { id: userId },
    create: {
      id: userId,
      email: userEmail,
    },
    update: { email: userEmail },
  });

  const formDataToStore: Record<string, unknown> = {
    templateId,
    projectName: snapshot.project.name,
    source,
    ...(payrollId ? { payrollId } : {}),
  };

  const newRow = await prisma.contract.create({
    data: {
      contractId: newContractId,
      contractType: 'custom_template',
      formData: formDataToStore as object,
      contractText: filledHtml,
      pdfPath: storageUrl,
      userId,
      organizationId,
      workerId,
      projectId,
    },
  });

  await recordWorkerContractHistory({
    workerId,
    projectId,
    templateId,
    pdfUrl: storageUrl,
  });

  logAppInfo('ContractFromTemplate.generate', 'Contract PDF generated', {
    organizationId,
    workerId,
    projectId,
    templateId,
    contractId: newContractId,
    source: source ?? 'worker_profile',
    pdfBytes: pdfBuffer.length,
    missingVariables: warnings?.missingVariables.length ?? 0,
  });

  return {
    contract: {
      id: newRow.id,
      contractId: newRow.contractId,
      contractType: newRow.contractType,
      pdfPath: newRow.pdfPath,
      createdAt: newRow.createdAt,
    },
    ...(warnings ? { warnings } : {}),
  };
}
