/**
 * Contract Controller
 * Maneja las peticiones HTTP relacionadas con la generación de contratos
 */

import { Request, Response } from 'express';
import { contractAssemblerService } from '../services/contractAssembler.service';
import { buildVariableMap } from '../services/contractVariables.service';
import { pdfService } from '../../pdf/services/pdf.service';
import type { ContractVariablesSnapshot } from '../../../services/contracts/contractVariableBuilder';
import { buildContractVariables } from '../../../services/contracts/contractVariableBuilder';
import { renderTemplate } from '../../../services/contracts/templateEngine';
import { validateTemplateVariables } from '../../../services/contracts/templateValidator';
import { prisma } from '../../../core/db/prisma';
import { recordWorkerContractHistory } from '../../construction/workers/workerContractHistory.service';
import {
  buildTemplateRenderVariables,
  generateCustomTemplateContract,
  ContractFromTemplateError,
} from '../services/contractFromTemplateGeneration.service';
import { validateContractFromTemplatePayload } from '../validators/contractFromTemplate.validation';
import { parseStoredUrl, readStoredFile } from '../../../core/storage/localStorage.service';
import {
  createSignedUrlForStoredUrl,
  validateSignedStoragePathForTenant,
} from '../../../core/storage/storageSignedUrl.service';
import {
  generateSequentialContractId,
  uploadContractPdfToStorage,
  buildContractsZipBuffer,
  generateUploadAndPersistBulkLaborContracts,
  type BulkLaborPreparedRow,
  type BulkLaborPdfResult,
} from '../services/contracts.service';
import type { ContractType } from '../services/contractAssembler.service';
import {
  VALID_CONTRACT_TYPES,
  REQUIRED_FIELDS_BY_CONTRACT_TYPE,
  isValidContractType,
} from '../../../mappers/contract.mapper';
import { devVerbose, logAppError, logAppInfo, logAppWarn } from '../../../core/logging/logger';
import {
  CONTRACT_VARIABLE_ALIASES,
  CONTRACT_VARIABLE_DEFINITIONS,
} from '../constants/contractVariablesCatalog';

/** Obtiene las variables requeridas SOLO de las cláusulas seleccionadas */
async function getRequiredVariablesFromClauses(
  selectedClauseCodes: string[]
): Promise<string[]> {
  const clauses = await prisma.clause.findMany({
    where: { clauseCode: { in: selectedClauseCodes } },
    select: { clauseText: true },
  });
  const requiredVariables = new Set<string>();
  clauses.forEach((c) => {
    const matches = c.clauseText?.match(/\{\{(.*?)\}\}/g);
    if (matches) {
      matches.forEach((v) =>
        requiredVariables.add(v.replace(/[{}]/g, '').trim())
      );
    }
  });
  return [...requiredVariables];
}

/** Interfaz para el body del request */
interface GenerateContractBody {
  contract_type: string;
  data: Record<string, string>;
  /** Cláusulas seleccionadas (modo dinámico). Opcional. */
  selected_clause_codes?: string[];
  /** ID del trabajador al que se asocia el contrato. Opcional. */
  worker_id?: string;
  /** ID del proyecto. Opcional. */
  project_id?: string;
}

const FORM_DATA_META_KEYS = new Set([
  'selected_clause_codes',
  'templateId',
  'payrollId',
  'source',
]);

function mergeFormDataOverride(
  baseJson: unknown,
  override: Record<string, unknown> | undefined
): Record<string, unknown> {
  const base =
    baseJson && typeof baseJson === 'object' && !Array.isArray(baseJson)
      ? { ...(baseJson as Record<string, unknown>) }
      : {};
  if (!override || typeof override !== 'object' || Array.isArray(override)) {
    return base;
  }
  return { ...base, ...override };
}

/**
 * Valida worker_id + project_id para Contract: misma org y asignación trabajador–obra.
 */
async function verifyWorkerAndProjectForOrganization(
  organizationId: string,
  workerIdRaw: string | undefined,
  projectIdRaw: string | undefined
): Promise<
  | { ok: true; workerId: string | null; projectId: string | null }
  | { ok: false; status: number; message: string }
> {
  const workerId = workerIdRaw?.trim() ?? '';
  const projectId = projectIdRaw?.trim() ?? '';
  if (!workerId && !projectId) {
    return { ok: true, workerId: null, projectId: null };
  }
  if (!workerId || !projectId) {
    return {
      ok: false,
      status: 400,
      message: 'worker_id y project_id deben enviarse juntos o omitirse ambos.',
    };
  }
  const worker = await prisma.worker.findFirst({
    where: { id: workerId, organizationId },
    select: { id: true },
  });
  if (!worker) {
    return {
      ok: false,
      status: 400,
      message: 'Trabajador no encontrado en la organización.',
    };
  }
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true },
  });
  if (!project) {
    return {
      ok: false,
      status: 400,
      message: 'Obra no encontrada en la organización.',
    };
  }
  const assigned = await prisma.workerProject.findFirst({
    where: { workerId, projectId },
    select: { workerId: true },
  });
  if (!assigned) {
    return {
      ok: false,
      status: 400,
      message: 'El trabajador no está asignado a esta obra.',
    };
  }
  return { ok: true, workerId, projectId };
}

function formDataToAssemblerData(raw: Record<string, unknown>): Record<string, string> {
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k === 'selected_clause_codes') continue;
    if (v == null) data[k] = '';
    else if (typeof v === 'string') data[k] = v;
    else if (typeof v === 'number' || typeof v === 'boolean') data[k] = String(v);
    else if (Array.isArray(v)) data[k] = v.map((x) => String(x)).join(', ');
    else data[k] = JSON.stringify(v);
  }
  return data;
}

function buildComparableData(
  contractType: string,
  mergedRaw: Record<string, unknown>
):
  | { templateId: string | null; fields: Record<string, string> }
  | { fields: Record<string, string>; clauses: string[] } {
  const META_KEYS = new Set([
    'templateId',
    'payrollId',
    'source',
    'selected_clause_codes',
    'projectName',
  ]);

  if (contractType === 'custom_template') {
    const filtered: Record<string, string> = {};

    for (const [k, v] of Object.entries(mergedRaw)) {
      if (META_KEYS.has(k)) continue;
      if (v === null || v === undefined) continue;

      filtered[k] = String(v).trim();
    }

    return {
      templateId:
        typeof mergedRaw.templateId === 'string' ? mergedRaw.templateId.trim() : null,
      fields: filtered,
    };
  }

  // ENSAMBLADO
  const data: Record<string, string> = {};

  for (const [k, v] of Object.entries(mergedRaw)) {
    if (k === 'selected_clause_codes') continue;
    if (v === null || v === undefined) continue;

    data[k] = String(v).trim();
  }

  const clauses = Array.isArray(mergedRaw.selected_clause_codes)
    ? [...mergedRaw.selected_clause_codes].sort()
    : [];

  return {
    fields: data,
    clauses,
  };
}

/**
 * Obtiene mensaje de error legible
 */
function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  return 'Error desconocido al generar el contrato';
}

/**
 * GET /contracts
 * Lista los contratos del usuario autenticado
 */
/**
 * GET /contracts/:id/download?workerId=
 * Valida organización y trabajador; redirige a un enlace firmado del PDF.
 */
export const downloadContractPdf = async (req: Request, res: Response): Promise<void> => {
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
    const workerId =
      typeof req.query.workerId === 'string' ? req.query.workerId.trim() : '';
    if (!workerId) {
      res.status(400).json({
        error: 'Validation error',
        message: 'Query workerId es requerido',
      });
      return;
    }

    const contract = await prisma.contract.findFirst({
      where: {
        OR: [{ id }, { contractId: id }],
        organizationId,
        workerId,
      },
      select: { pdfPath: true, id: true },
    });

    if (!contract?.pdfPath?.trim()) {
      res.status(404).json({
        error: 'Not found',
        message: 'Contrato no encontrado o sin PDF',
      });
      return;
    }

    // La URL guardada no da acceso por sí sola: se redirige a un enlace firmado.
    const storedUrl = contract.pdfPath.trim();
    const parsed = parseStoredUrl(storedUrl);
    const signed =
      parsed && validateSignedStoragePathForTenant(parsed.path, organizationId).ok
        ? await createSignedUrlForStoredUrl(storedUrl)
        : null;
    if (!signed?.ok) {
      res.status(404).json({
        error: 'Not found',
        message: 'El PDF del contrato no está disponible',
      });
      return;
    }

    res.redirect(302, signed.signedUrl);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('ContractController.download', error);
    res.status(500).json({
      error: 'Error al descargar contrato',
      message,
    });
  }
};

/**
 * GET /contracts/variables
 * Lista canónica para UI (key, label, category, example).
 * `acceptedAliasKeys` solo sirve para validar plantillas en cliente (alias de runtime, no documentados en UI).
 */
export const getContractVariablesCatalog = async (_req: Request, res: Response): Promise<void> => {
  res.json({
    variables: CONTRACT_VARIABLE_DEFINITIONS,
    acceptedAliasKeys: Object.keys(CONTRACT_VARIABLE_ALIASES).sort(),
  });
};

export const listContracts = async (req: Request, res: Response): Promise<void> => {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Debes pertenecer a una organización. Envía X-Organization-Id o únete a una organización.',
      });
      return;
    }

    const contracts = await prisma.contract.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        contractId: true,
        contractType: true,
        formData: true,
        pdfPath: true,
        createdAt: true,
      },
    });
    res.json({ contracts });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('ContractController.list', error);
    res.status(500).json({
      error: 'Error al listar contratos',
      message,
    });
  }
};

/**
 * POST /contracts/preview
 * - Modo plantilla HTML: body `{ template, workerId, projectId }` → sustitución con datos reales (misma lógica que generación).
 * - Modo ensamblado: body `{ contract_type, data, ... }` → `contractAssemblerService`.
 */
export const previewContract = async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body as Record<string, unknown>;
    const templateRaw = body.template;
    const workerId =
      typeof body.workerId === 'string'
        ? body.workerId.trim()
        : body.workerId != null
          ? String(body.workerId).trim()
          : '';
    const projectId =
      typeof body.projectId === 'string'
        ? body.projectId.trim()
        : body.projectId != null
          ? String(body.projectId).trim()
          : '';

    if (templateRaw !== undefined && templateRaw !== null) {
      if (typeof templateRaw !== 'string') {
        res.status(400).json({
          error: 'Validation error',
          message: 'template debe ser un string (HTML o texto con {{variables}}).',
        });
        return;
      }

      const organizationId = req.organizationId;
      if (!organizationId) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'Debes pertenecer a una organización.',
        });
        return;
      }

      if (!workerId || !projectId) {
        res.status(400).json({
          error: 'Validation error',
          message: 'Para vista previa de plantilla se requieren workerId y projectId.',
        });
        return;
      }

      try {
        const snapshot = await buildContractVariables({
          workerId,
          projectId,
          organizationId,
        });
        const variables = buildTemplateRenderVariables(snapshot, {});
        const validation = validateTemplateVariables(templateRaw, variables);
        if (!validation.valid) {
          logAppWarn(
            'ContractController.preview',
            'Missing template variables in preview; rendering placeholders',
            {
              missingCount: String(validation.missing.length),
              missingKeys: validation.missing.slice(0, 40).join('|'),
            }
          );
        }
        const contractText = renderTemplate(templateRaw, variables);
        res.json({
          contractText,
          ...(validation.valid
            ? {}
            : { warnings: { missingVariables: validation.missing } }),
        });
      } catch (err) {
        const message = getReadableErrorMessage(err);
        res.status(404).json({
          error: 'Not found',
          message,
        });
      }
      return;
    }

    devVerbose('CONTROLLER EXECUTED', req.originalUrl);
    devVerbose('REQUEST BODY', req.body);
    devVerbose('[Preview] BODY:', JSON.stringify(req.body, null, 2));

    const { contract_type, data } = req.body as GenerateContractBody;
    const selected_clause_codes = Array.isArray(req.body.selected_clause_codes)
      ? req.body.selected_clause_codes.filter(Boolean)
      : undefined;
    devVerbose('[Preview] SELECTED CLAUSES:', selected_clause_codes);

    if (!contract_type || !isValidContractType(contract_type)) {
      res.status(400).json({
        error: 'Tipo de contrato inválido',
        validTypes: [...VALID_CONTRACT_TYPES],
      });
      return;
    }

    const options = selected_clause_codes?.length
      ? { selectedClauseCodes: selected_clause_codes }
      : undefined;

    let missing: string[];
    let requiredVariables: string[];
    if (options?.selectedClauseCodes?.length) {
      requiredVariables = await getRequiredVariablesFromClauses(
        options.selectedClauseCodes
      );
      missing = requiredVariables.filter((v) => !data?.[v]?.trim());
    } else {
      requiredVariables =
        REQUIRED_FIELDS_BY_CONTRACT_TYPE[contract_type] ||
        REQUIRED_FIELDS_BY_CONTRACT_TYPE.obra_parcial;
      missing = requiredVariables.filter((field) => !data?.[field]?.trim());
    }
    devVerbose('[Preview] REQUIRED VARIABLES:', [...requiredVariables]);
    devVerbose('[Preview] MISSING:', missing);

    if (missing.length > 0) {
      res.status(200).json({
        validation_error: true,
        message: 'Faltan datos requeridos para generar el contrato.',
        missing,
      });
      return;
    }

    const result = await contractAssemblerService.assembleContract(
      contract_type as ContractType,
      data,
      options
    );

    res.json({ contractText: result.contractText });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('ContractController.preview', error);
    res.status(500).json({
      error: 'Error al generar la vista previa',
      message,
    });
  }
};

/**
 * POST /contracts/generate
 * Genera un contrato en PDF a partir del tipo y datos del formulario
 */
export const generateContract = async (req: Request, res: Response): Promise<void> => {
  try {
    devVerbose('CONTROLLER EXECUTED', req.originalUrl);
    devVerbose('REQUEST BODY', req.body);
    const { contract_type, data, worker_id, project_id } = req.body as GenerateContractBody;

    if (!contract_type || !isValidContractType(contract_type)) {
      res.status(400).json({
        error: 'Tipo de contrato inválido',
        validTypes: [...VALID_CONTRACT_TYPES],
      });
      return;
    }

    const options = Array.isArray(req.body.selected_clause_codes)
      ? { selectedClauseCodes: req.body.selected_clause_codes.filter(Boolean) }
      : undefined;

    let missing: string[];
    if (options?.selectedClauseCodes?.length) {
      const requiredVariables = await getRequiredVariablesFromClauses(
        options.selectedClauseCodes
      );
      missing = requiredVariables.filter((v) => !data?.[v]?.trim());
    } else {
      const requiredFields =
        REQUIRED_FIELDS_BY_CONTRACT_TYPE[contract_type] ||
        REQUIRED_FIELDS_BY_CONTRACT_TYPE.obra_parcial;
      missing = requiredFields.filter((field) => !data?.[field]?.trim());
    }
    if (missing.length > 0) {
      res.status(200).json({
        validation_error: true,
        message: 'Faltan datos requeridos para generar el contrato.',
        missing,
      });
      return;
    }

    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message:
          'Se requiere organización activa. Envía X-Organization-Id o selecciona una organización.',
      });
      return;
    }

    const wpCheck = await verifyWorkerAndProjectForOrganization(
      organizationId,
      worker_id,
      project_id
    );
    if (!wpCheck.ok) {
      res.status(wpCheck.status).json({
        error: 'Validation error',
        message: wpCheck.message,
      });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'No autorizado', message: 'Usuario no autenticado' });
      return;
    }

    const selectedCodesForStorage = Array.isArray(req.body.selected_clause_codes)
      ? (req.body.selected_clause_codes as unknown[]).filter(
          (x): x is string => typeof x === 'string' && x.trim() !== ''
        )
      : undefined;

    const formDataToPersist: Record<string, unknown> = {
      ...(data && typeof data === 'object' && !Array.isArray(data) ? data : {}),
      ...(selectedCodesForStorage?.length
        ? { selected_clause_codes: selectedCodesForStorage }
        : {}),
    };

    const latest = await prisma.contract.findFirst({
      where: {
        organizationId,
        workerId: wpCheck.workerId,
        projectId: wpCheck.projectId,
        contractType: contract_type,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (latest?.formData) {
      const fd = latest.formData;
      if (typeof fd === 'object' && fd !== null && !Array.isArray(fd)) {
        const prev = buildComparableData(
          contract_type,
          fd as Record<string, unknown>
        );
        const next = buildComparableData(contract_type, formDataToPersist);
        if (JSON.stringify(prev) === JSON.stringify(next)) {
          logAppInfo('ContractController.generate', 'Idempotency hit', {
            organizationId,
            contractId: latest.contractId,
            workerId: wpCheck.workerId,
            projectId: wpCheck.projectId,
            contractType: contract_type,
          });
          res.json({
            success: true,
            contract: latest,
            reused: true,
          });
          return;
        }
      }
    }

    devVerbose('[Pipeline] Generating contract');

    const { contractText, clauseCount } = await contractAssemblerService.assembleContract(
      contract_type as ContractType,
      data,
      options
    );

    const contractId = await generateSequentialContractId(organizationId);

    devVerbose('[Pipeline] Generating PDF');
    const pdfBuffer = await pdfService.generateFromHtml(contractText);

    const pathPrefix = organizationId;
    const { publicUrl: storageUrl } = await uploadContractPdfToStorage({
      pathPrefix,
      fileName: `${contractId}.pdf`,
      pdfBuffer,
    });
    devVerbose(`[Pipeline] Uploaded PDF to Storage: ${pathPrefix}/${contractId}.pdf`);

    await prisma.user.upsert({
      where: { id: userId },
      create: {
        id: userId,
        email: req.user!.email ?? '',
      },
      update: { email: req.user!.email ?? '' },
    });

    await prisma.contract.create({
      data: {
        contractId,
        contractType: contract_type,
        formData: formDataToPersist as object,
        contractText,
        pdfPath: storageUrl,
        userId,
        organizationId,
        workerId: wpCheck.workerId,
        projectId: wpCheck.projectId,
      },
    });

    logAppInfo('ContractController.generate', 'Contract PDF generated', {
      organizationId,
      userId,
      contractId,
      contractType: contract_type,
      workerId: wpCheck.workerId,
      projectId: wpCheck.projectId,
      clauseCount,
      pdfBytes: pdfBuffer.length,
    });

    const wId = wpCheck.workerId;
    const pId = wpCheck.projectId;
    if (wId && pId && storageUrl) {
      const tidRaw =
        data && typeof data === 'object' && 'templateId' in data
          ? (data as Record<string, unknown>).templateId
          : null;
      const tid =
        typeof tidRaw === 'string' && tidRaw.trim() ? tidRaw.trim() : null;
      await recordWorkerContractHistory({
        workerId: wId,
        projectId: pId,
        templateId: tid,
        pdfUrl: storageUrl,
      });
    }

    devVerbose('[Pipeline] --- Summary ---');
    devVerbose(`[Pipeline] Contract ID: ${contractId}`);
    devVerbose(`[Pipeline] Contract type: ${contract_type}`);
    devVerbose(`[Pipeline] Clauses used: ${clauseCount}`);
    devVerbose(`[Pipeline] Final contract length: ${contractText.length} characters`);

    const responseFileName = `${contractId}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${responseFileName}"`);
    res.setHeader('X-Contract-Id', contractId);
    res.setHeader('X-Pdf-Url', storageUrl);
    res.setHeader('X-Pdf-Path', storageUrl);
    res.send(pdfBuffer);
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('ContractController.generate', error);
    res.status(500).json({
      error: 'Error al generar el contrato',
      message,
    });
  }
};

/**
 * POST /contracts/generate-from-template
 * Genera un contrato desde plantilla custom (tipo contract), PDF en storage y registro en BD.
 * Body: { templateId, workerId, projectId } — requiere asignación trabajador–obra.
 */
export const generateContractFromTemplate = async (
  req: Request,
  res: Response
): Promise<void> => {
  const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Debes pertenecer a una organización.',
      });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'No autorizado', message: 'Usuario no autenticado' });
      return;
    }

    const validation = validateContractFromTemplatePayload(req.body);
    if (!validation.ok) {
      res.status(400).json({
        error: 'Validation error',
        message: validation.message,
      });
      return;
    }
    const { templateId, workerId, projectId } = validation;

    try {
      const result = await generateCustomTemplateContract({
        organizationId,
        userId,
        userEmail: req.user!.email ?? '',
        templateId,
        workerId,
        projectId,
        source: 'worker_profile',
      });
      res.status(201).json({
        contract: result.contract,
        ...(result.warnings ? { warnings: result.warnings } : {}),
      });
    } catch (err) {
      if (err instanceof ContractFromTemplateError) {
        if (err.code === 'WORKER_NOT_FOUND' || err.code === 'TEMPLATE_NOT_FOUND') {
          res.status(404).json({
            error: 'Not found',
            message: err.message,
          });
          return;
        }
        if (err.code === 'SNAPSHOT_ERROR') {
          res.status(400).json({
            error: 'Validation error',
            message: err.message,
          });
          return;
        }
      }
      const message = getReadableErrorMessage(err);
      logAppError('ContractController.generateFromTemplate', err);
      res.status(500).json({
        error: 'Error al generar el contrato',
        message,
      });
    }
};

/**
 * POST /contracts/regenerate/:id
 * Duplica la lógica de generación en un registro nuevo; no actualiza el original.
 */
export const regenerateContract = async (req: Request, res: Response): Promise<void> => {
  try {
    const paramId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!paramId) {
      res.status(400).json({ error: 'Validation error', message: 'id es requerido' });
      return;
    }

    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(400).json({
        error: 'Validation error',
        message:
          'Se requiere organización activa. Envía X-Organization-Id o selecciona una organización.',
      });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'No autorizado', message: 'Usuario no autenticado' });
      return;
    }

    /** Aislamiento multi-tenant: el contrato debe pertenecer a la org de la sesión (id o contractId). */
    const original = await prisma.contract.findFirst({
      where: {
        organizationId,
        OR: [{ id: paramId }, { contractId: paramId }],
      },
    });

    if (!original) {
      res.status(404).json({
        error: 'Not found',
        message: 'Contrato no encontrado',
      });
      return;
    }

    const bodyOverride =
      req.body?.formData && typeof req.body.formData === 'object' && !Array.isArray(req.body.formData)
        ? (req.body.formData as Record<string, unknown>)
        : {};

    const mergedRaw = mergeFormDataOverride(original.formData, bodyOverride);

    const selectedFromBody = Array.isArray(req.body?.selected_clause_codes)
      ? (req.body.selected_clause_codes as unknown[]).filter(
          (x): x is string => typeof x === 'string' && x.trim() !== ''
        )
      : undefined;
    const storedCodes = mergedRaw['selected_clause_codes'];
    const selectedFromStored = Array.isArray(storedCodes)
      ? storedCodes.filter((x): x is string => typeof x === 'string' && x.trim() !== '')
      : undefined;
    const selected_clause_codes = selectedFromBody?.length
      ? selectedFromBody
      : selectedFromStored;

    const contract_type = original.contractType;

    if (contract_type === 'quick_contract') {
      res.status(400).json({
        error: 'Not supported',
        message:
          'Los contratos rápidos no se regeneran desde aquí. Crea uno nuevo desde el flujo de contrato rápido.',
      });
      return;
    }

    await prisma.user.upsert({
      where: { id: userId },
      create: {
        id: userId,
        email: req.user!.email ?? '',
      },
      update: { email: req.user!.email ?? '' },
    });

    /** PDF + persistencia para plantilla personalizada (nómina / bulk) */
    if (contract_type === 'custom_template') {
      if (!organizationId || !original.workerId || !original.projectId) {
        res.status(400).json({
          error: 'Validation error',
          message: 'Este contrato no tiene datos suficientes para regenerar la plantilla personalizada.',
        });
        return;
      }

      const templateIdRaw = mergedRaw['templateId'];
      const templateId =
        typeof templateIdRaw === 'string'
          ? templateIdRaw.trim()
          : templateIdRaw != null
            ? String(templateIdRaw).trim()
            : '';
      if (!templateId) {
        res.status(400).json({
          error: 'Validation error',
          message: 'Falta templateId en los datos del contrato.',
        });
        return;
      }

      const customTemplate = await prisma.contractTemplateCustom.findFirst({
        where: { id: templateId, organizationId, type: 'contract' },
      });

      if (!customTemplate) {
        res.status(404).json({
          error: 'Not found',
          message: 'Plantilla personalizada no encontrada o no es de tipo contrato',
        });
        return;
      }

      let snapshot: ContractVariablesSnapshot;
      try {
        snapshot = await buildContractVariables({
          workerId: original.workerId,
          projectId: original.projectId,
          organizationId,
        });
      } catch (err) {
        res.status(404).json({
          error: 'Not found',
          message:
            err instanceof Error
              ? err.message
              : 'Trabajador, obra o asignación no válidos para regenerar el contrato.',
        });
        return;
      }

      const custom: Record<string, string> = {};
      for (const [k, v] of Object.entries(mergedRaw)) {
        if (FORM_DATA_META_KEYS.has(k) || k === 'projectName') continue;
        if (v == null) continue;
        custom[k] = typeof v === 'string' ? v : String(v);
      }

      const variables = buildTemplateRenderVariables(snapshot, custom);
      const validation = validateTemplateVariables(customTemplate.html, variables);
      let regenerateWarnings: { missingVariables: string[] } | undefined;
      if (!validation.valid) {
        regenerateWarnings = { missingVariables: validation.missing };
        logAppWarn(
          'ContractController.regenerate',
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

      const pathPrefix = `${organizationId}/${original.workerId}`;
      const { publicUrl: storageUrl } = await uploadContractPdfToStorage({
        pathPrefix,
        fileName: `${newContractId}.pdf`,
        pdfBuffer,
      });

      const formDataToStore: Record<string, unknown> = {
        ...mergedRaw,
        templateId,
        projectName: snapshot.project.name,
      };

      const latest = await prisma.contract.findFirst({
        where: {
          organizationId,
          workerId: original.workerId,
          projectId: original.projectId,
          contractType: contract_type,
          formData: {
            path: ['templateId'],
            equals: templateId,
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (latest?.formData) {
        const fd = latest.formData;
        if (typeof fd === 'object' && fd !== null && !Array.isArray(fd)) {
          const prev = buildComparableData(
            'custom_template',
            fd as Record<string, unknown>
          );
          const next = buildComparableData('custom_template', mergedRaw);
          if (JSON.stringify(prev) === JSON.stringify(next)) {
            logAppInfo('ContractController.regenerate', 'Idempotency hit', {
              organizationId,
              userId,
              originalContractId: original.contractId,
              contractId: latest.contractId,
              workerId: original.workerId,
              projectId: original.projectId,
              contractType: 'custom_template',
            });
            res.json({
              success: true,
              contract: latest,
              reused: true,
            });
            return;
          }
        }
      }

      const newRow = await prisma.contract.create({
        data: {
          contractId: newContractId,
          contractType: 'custom_template',
          formData: formDataToStore as object,
          contractText: filledHtml,
          pdfPath: storageUrl,
          userId,
          organizationId,
          workerId: original.workerId,
          projectId: original.projectId,
        },
      });

      if (original.workerId && original.projectId && storageUrl) {
        await recordWorkerContractHistory({
          workerId: original.workerId,
          projectId: original.projectId,
          templateId,
          pdfUrl: storageUrl,
        });
      }

      logAppInfo('ContractController.regenerate', 'Contract PDF regenerated', {
        organizationId,
        userId,
        originalContractId: original.contractId,
        contractId: newContractId,
        contractType: 'custom_template',
        workerId: original.workerId,
        projectId: original.projectId,
        templateId,
        pdfBytes: pdfBuffer.length,
        missingVariables: regenerateWarnings?.missingVariables.length ?? 0,
      });

      res.status(201).json({
        message:
          'Se generó un nuevo contrato. El contrato anterior no fue modificado y permanece en el historial.',
        contract: {
          id: newRow.id,
          contractId: newRow.contractId,
          contractType: newRow.contractType,
          formData: newRow.formData,
          pdfPath: newRow.pdfPath,
          createdAt: newRow.createdAt,
        },
        ...(regenerateWarnings ? { warnings: regenerateWarnings } : {}),
      });
      return;
    }

    if (!isValidContractType(contract_type)) {
      res.status(400).json({
        error: 'Not supported',
        message: `El tipo de contrato "${contract_type}" no admite regeneración automática.`,
        contractType: contract_type,
      });
      return;
    }

    const options = selected_clause_codes?.length
      ? { selectedClauseCodes: selected_clause_codes }
      : undefined;

    const data = formDataToAssemblerData(mergedRaw);

    let missing: string[];
    if (options?.selectedClauseCodes?.length) {
      const requiredVariables = await getRequiredVariablesFromClauses(
        options.selectedClauseCodes
      );
      missing = requiredVariables.filter((v) => !data?.[v]?.trim());
    } else {
      const requiredFields =
        REQUIRED_FIELDS_BY_CONTRACT_TYPE[contract_type] ||
        REQUIRED_FIELDS_BY_CONTRACT_TYPE.obra_parcial;
      missing = requiredFields.filter((field) => !data?.[field]?.trim());
    }
    if (missing.length > 0) {
      res.status(200).json({
        validation_error: true,
        message: 'Faltan datos requeridos para generar el contrato.',
        missing,
      });
      return;
    }

    const { contractText, clauseCount } = await contractAssemblerService.assembleContract(
      contract_type as ContractType,
      data,
      options
    );

    const newContractId = await generateSequentialContractId(organizationId);
    const pdfBuffer = await pdfService.generateFromHtml(contractText);

    const pathPrefix =
      organizationId && original.workerId
        ? `${organizationId}/${original.workerId}`
        : organizationId;

    const { publicUrl: storageUrl } = await uploadContractPdfToStorage({
      pathPrefix,
      fileName: `${newContractId}.pdf`,
      pdfBuffer,
    });

    const formDataToStore: Record<string, unknown> = {
      ...data,
      ...(selected_clause_codes?.length ? { selected_clause_codes: selected_clause_codes } : {}),
    };

    const latest = await prisma.contract.findFirst({
      where: {
        organizationId,
        workerId: original.workerId,
        projectId: original.projectId,
        contractType: contract_type,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (latest?.formData) {
      const fd = latest.formData;
      if (typeof fd === 'object' && fd !== null && !Array.isArray(fd)) {
        const prev = buildComparableData(contract_type, fd as Record<string, unknown>);
        const next = buildComparableData(contract_type, mergedRaw);
        if (JSON.stringify(prev) === JSON.stringify(next)) {
          logAppInfo('ContractController.regenerate', 'Idempotency hit', {
            organizationId,
            userId,
            originalContractId: original.contractId,
            contractId: latest.contractId,
            workerId: original.workerId,
            projectId: original.projectId,
            contractType: contract_type,
          });
          res.json({
            success: true,
            contract: latest,
            reused: true,
          });
          return;
        }
      }
    }

    const newRow = await prisma.contract.create({
      data: {
        contractId: newContractId,
        contractType: contract_type,
        formData: formDataToStore as object,
        contractText,
        pdfPath: storageUrl,
        userId,
        organizationId,
        workerId: original.workerId,
        projectId: original.projectId,
      },
    });

    if (original.workerId && original.projectId && storageUrl) {
      await recordWorkerContractHistory({
        workerId: original.workerId,
        projectId: original.projectId,
        templateId: null,
        pdfUrl: storageUrl,
      });
    }

    devVerbose('[Regenerate] --- Summary ---');
    devVerbose(`[Regenerate] New contract ID: ${newContractId} (from ${original.contractId})`);
    devVerbose(`[Regenerate] Clauses used: ${clauseCount}`);

    logAppInfo('ContractController.regenerate', 'Contract PDF regenerated', {
      organizationId,
      userId,
      originalContractId: original.contractId,
      contractId: newContractId,
      contractType: contract_type,
      workerId: original.workerId,
      projectId: original.projectId,
      clauseCount,
      pdfBytes: pdfBuffer.length,
    });

    res.status(201).json({
      message:
        'Se generó un nuevo contrato. El contrato anterior no fue modificado y permanece en el historial.',
      contract: {
        id: newRow.id,
        contractId: newRow.contractId,
        contractType: newRow.contractType,
        formData: newRow.formData,
        pdfPath: newRow.pdfPath,
        createdAt: newRow.createdAt,
      },
    });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('ContractController.regenerate', error, {
      contractId: req.params.id,
      organizationId: req.organizationId,
      userId: req.user?.id,
    });
    res.status(500).json({
      error: 'Error al regenerar el contrato',
      message,
    });
  }
};

const LABOR_CONTRACT_TYPES = [
  'laboral_indefinido',
  'laboral_capacitacion',
  'laboral_determinado',
  'laboral_prueba',
  'laboral_temporada',
  'laboral_obra',
] as const;

function isLaborContractType(t: string): t is (typeof LABOR_CONTRACT_TYPES)[number] {
  return (LABOR_CONTRACT_TYPES as readonly string[]).includes(t);
}

/** Worker entry for new format: workers[] */
interface WorkerBulkEntry {
  workerId: string;
  contractType?: string;
  overrides?: Record<string, string>;
}

/** Body for POST /contracts/bulk */
interface BulkContractBody {
  payrollId: string;
  /** Custom template ID; when set, use template html instead of contractType */
  templateId?: string;
  /** New format: workers with optional contractType and overrides per worker */
  workers?: WorkerBulkEntry[];
  /** Legacy format: flat worker IDs, uses body.contractType for all */
  workerIds?: string[];
  /** Default contractType when using workerIds or when worker has no contractType */
  contractType?: string;
}

/**
 * Normalizes input to workers[] format.
 * Supports: { workers: [...] } (new) or { workerIds: [], contractType? } (legacy).
 */
function normalizeBulkInput(body: BulkContractBody): { workerIds: string[]; workerEntries: Map<string, WorkerBulkEntry> } {
  const defaultContractType = (body.contractType?.trim() || 'laboral_indefinido') as string;

  if (Array.isArray(body.workers) && body.workers.length > 0) {
    const workerIds: string[] = [];
    const workerEntries = new Map<string, WorkerBulkEntry>();
    for (const w of body.workers) {
      const workerId = typeof w?.workerId === 'string' ? w.workerId.trim() : '';
      if (!workerId) continue;
      workerIds.push(workerId);
      workerEntries.set(workerId, {
        workerId,
        contractType: w.contractType?.trim() || defaultContractType,
        overrides: w.overrides && typeof w.overrides === 'object' ? w.overrides : {},
      });
    }
    return { workerIds, workerEntries };
  }

  const workerIds = Array.isArray(body.workerIds)
    ? body.workerIds.filter((id): id is string => typeof id === 'string' && id.trim() !== '')
    : [];

  const workerEntries = new Map<string, WorkerBulkEntry>();
  for (const id of workerIds) {
    workerEntries.set(id, {
      workerId: id,
      contractType: defaultContractType,
      overrides: {},
    });
  }
  return { workerIds, workerEntries };
}

/** Fechas/duraciones según tipo de contrato (misma lógica que antes en bulk sin plantilla). */
function buildLaborContractExtras(
  contractType: string,
  weekStart: Date | null
): Record<string, string> {
  const extras: Record<string, string> = {};
  if (contractType === 'laboral_determinado' || contractType === 'laboral_temporada') {
    const end = weekStart ? new Date(weekStart) : new Date();
    end.setMonth(end.getMonth() + 6);
    extras.fecha_termino = end.toISOString().slice(0, 10);
  }
  if (contractType === 'laboral_capacitacion') {
    extras.duracion_capacitacion = '3 meses';
  }
  if (contractType === 'laboral_prueba') {
    extras.duracion_prueba = '30 días';
  }
  return extras;
}

/**
 * Builds base custom vars from worker, project, contractType (defaults).
 * Overrides from request are merged on top by the caller.
 */
function buildBaseCustom(
  worker: { name: string; position?: string; weeklySalary?: unknown },
  projectName: string,
  fechaInicio: string,
  weekStart: Date | null,
  contractType: string
): Record<string, string> {
  const salarioVal = worker.weeklySalary != null ? Number(worker.weeklySalary) : 0;
  return {
    nombre_empresa: projectName,
    nombre_trabajador: worker.name,
    puesto: worker.position || 'Trabajador',
    salario: String(salarioVal),
    fecha_inicio: fechaInicio,
    ...buildLaborContractExtras(contractType, weekStart),
  };
}

/**
 * POST /contracts/bulk
 * Genera un PDF por trabajador, sube a `contracts/{organizationId}/{workerId}/{contractId}.pdf`.
 * ZIP (varios contratos): por defecto cuando hay más de un resultado (`results.length > 1`),
 * salvo `?zip=false` (compatibilidad: primer PDF + `X-Contracts-Json`).
 * Un solo contrato: siempre un PDF (ignora ZIP salvo futuros usos de `?zip=true` explícito).
 *
 * New input: { payrollId, workers: [{ workerId, contractType?, overrides? }] }
 * Legacy input: { payrollId, workerIds: [], contractType? }
 */
export const generateBulkContracts = async (req: Request, res: Response): Promise<void> => {
  try {
    const organizationId = req.organizationId ?? (req.user as { organizationId?: string })?.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Debes pertenecer a una organización.',
      });
      return;
    }

    const body = req.body as BulkContractBody;
    const payrollId = body.payrollId?.trim();
    const { workerIds, workerEntries } = normalizeBulkInput(body);

    if (!payrollId || workerIds.length === 0) {
      res.status(400).json({
        error: 'Validation error',
        message: 'payrollId and workers[] (or workerIds[]) are required',
      });
      return;
    }

    const payroll = await prisma.payroll.findFirst({
      where: {
        id: payrollId,
        project: { organizationId },
      },
      include: {
        project: { select: { name: true } },
        items: {
          where: { workerId: { in: workerIds } },
          include: {
            worker: {
              select: {
                id: true,
                name: true,
                position: true,
                weeklySalary: true,
                rfc: true,
                curp: true,
                nss: true,
              },
            },
          },
        },
      },
    });

    if (!payroll || payroll.items.length === 0) {
      res.status(404).json({
        error: 'Not found',
        message: 'Nómina o trabajadores no encontrados',
      });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'No autorizado', message: 'Usuario no autenticado' });
      return;
    }

    const projectName = payroll.project.name;
    const weekStart = payroll.weekStart ? new Date(payroll.weekStart) : null;
    const fechaInicio = weekStart
      ? weekStart.toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    const templateId = body.templateId?.trim();

    const orderMap = new Map(workerIds.map((id, i) => [id, i]));
    const sortedItems = [...payroll.items].sort(
      (a, b) => (orderMap.get(a.workerId) ?? 999) - (orderMap.get(b.workerId) ?? 999)
    );

    const prepared: BulkLaborPreparedRow[] = [];
    let bulkTemplateWarnings: { missingVariables: string[] } | undefined;

    if (templateId) {
      const customTemplate = await prisma.contractTemplateCustom.findFirst({
        where: { id: templateId, organizationId, type: 'contract' },
      });
      if (!customTemplate) {
        res.status(404).json({
          error: 'Not found',
          message: 'Plantilla personalizada no encontrada o no es de tipo contrato',
        });
        return;
      }

      const missingVariableKeys = new Set<string>();

      for (const item of sortedItems) {
        const worker = item.worker;
        if (!worker) continue;

        const entry = workerEntries.get(worker.id);
        if (!entry) continue;

        let snapshot: ContractVariablesSnapshot;
        try {
          snapshot = await buildContractVariables({
            workerId: worker.id,
            projectId: payroll.projectId,
            organizationId,
          });
        } catch {
          continue;
        }

        const contractType = entry.contractType || 'laboral_indefinido';
        const custom: Record<string, string> = {
          fecha_inicio:
            snapshot.dates.payrollWeekStart ?? snapshot.dates.start ?? fechaInicio,
          ...buildLaborContractExtras(contractType, weekStart),
        };
        if (entry.overrides && typeof entry.overrides === 'object') {
          for (const [k, v] of Object.entries(entry.overrides)) {
            if (!k || v === undefined || v === null) continue;
            if (typeof v === 'string' || typeof v === 'number') custom[k] = String(v).trim();
          }
        }

        const variables = buildTemplateRenderVariables(snapshot, custom);
        const validation = validateTemplateVariables(customTemplate.html, variables);
        if (!validation.valid) {
          for (const m of validation.missing) {
            missingVariableKeys.add(m);
          }
        }
        const filledHtml = renderTemplate(customTemplate.html, variables);
        prepared.push({
          workerId: worker.id,
          workerName: worker.name,
          contractType: 'custom_template',
          contractText: filledHtml,
          formData: {
            ...custom,
            templateId,
            payrollId,
            projectName: snapshot.project.name,
            source: 'payroll_bulk',
          },
          rawHtml: true,
        });
      }

      if (missingVariableKeys.size > 0) {
        bulkTemplateWarnings = { missingVariables: [...missingVariableKeys].sort() };
        logAppWarn(
          'ContractController.bulkLabor',
          'Missing template variables in bulk; rendering placeholders',
          {
            templateId,
            organizationId,
            missingCount: String(missingVariableKeys.size),
            missingKeys: bulkTemplateWarnings.missingVariables.slice(0, 40).join('|'),
          }
        );
      }
    } else {
      for (const item of sortedItems) {
        const worker = item.worker;
        if (!worker) continue;

        const entry = workerEntries.get(worker.id);
        if (!entry) continue;

        const contractType = (entry.contractType || 'laboral_indefinido').trim();
        if (!isLaborContractType(contractType)) {
          continue;
        }

        const baseCustom = buildBaseCustom(
          worker,
          projectName,
          fechaInicio,
          weekStart,
          contractType
        );
        const custom: Record<string, string> = { ...baseCustom };
        if (entry.overrides && typeof entry.overrides === 'object') {
          for (const [k, v] of Object.entries(entry.overrides)) {
            if (!k || v === undefined || v === null) continue;
            if (typeof v === 'string' || typeof v === 'number') {
              custom[k] = String(v).trim();
            }
          }
        }

        const formData = buildVariableMap({
          worker: {
            name: worker.name,
            position: worker.position,
            weeklySalary: worker.weeklySalary != null ? Number(worker.weeklySalary) : undefined,
            rfc: worker.rfc,
            curp: worker.curp,
            nss: worker.nss,
          },
          project: { name: projectName },
          custom,
        });

        const { contractText } = await contractAssemblerService.assembleContract(
          contractType as ContractType,
          formData,
          undefined
        );
        prepared.push({
          workerId: worker.id,
          workerName: worker.name,
          contractType,
          contractText,
          formData: {
            ...(formData as Record<string, unknown>),
            payrollId,
            projectName,
            source: 'payroll_bulk',
          },
          rawHtml: false,
        });
      }
    }

    if (prepared.length === 0) {
      res.status(404).json({
        error: 'Not found',
        message: 'No se encontraron trabajadores válidos',
      });
      return;
    }

    const resultsRaw = await generateUploadAndPersistBulkLaborContracts({
      user: { id: userId, email: req.user?.email },
      organizationId,
      projectId: payroll.projectId,
      prepared,
    });

    const results: Array<BulkLaborPdfResult & { pdfBuffer: Buffer }> =
      await Promise.all(
        resultsRaw.map(
          async (
            r
          ): Promise<BulkLaborPdfResult & { pdfBuffer: Buffer }> => {
            if (r.pdfBuffer != null) {
              return { ...r, pdfBuffer: r.pdfBuffer };
            }
            if (!r.pdfPath?.trim()) {
              throw new Error('Falta URL de PDF en resultado de contrato');
            }
            return {
              ...r,
              pdfBuffer: await readStoredFile(r.pdfPath),
            };
          }
        )
      );

    const wantZip =
      results.length > 1
        ? req.query.zip !== 'false'
        : req.query.zip === 'true';
    const meta = results.map((r) => ({
      contractId: r.contractId,
      workerId: r.workerId,
      pdfUrl: r.pdfPath,
      fileName: r.downloadFileName,
    }));
    const jsonB64 = Buffer.from(JSON.stringify(meta), 'utf8').toString('base64');
    res.setHeader('X-Contracts-Json', jsonB64);
    res.setHeader('X-Contract-Count', String(results.length));
    if (bulkTemplateWarnings) {
      res.setHeader(
        'X-Contract-Warnings',
        Buffer.from(
          JSON.stringify({ warnings: bulkTemplateWarnings }),
          'utf8'
        ).toString('base64')
      );
    }

    if (wantZip) {
      const usedZipNames = new Set<string>();
      const zipEntries = results.map((r) => {
        let name = r.downloadFileName;
        let n = 0;
        while (usedZipNames.has(name)) {
          n += 1;
          name = r.downloadFileName.replace(/\.pdf$/i, `_${n}.pdf`);
        }
        usedZipNames.add(name);
        return { name, buffer: r.pdfBuffer };
      });
      const zipBuf = await buildContractsZipBuffer(zipEntries);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="contratos-laborales-${Date.now()}.zip"`
      );
      res.setHeader('X-Pdf-Url', results[0]?.pdfPath ?? '');
      res.setHeader('X-Pdf-Path', results[0]?.pdfPath ?? '');
      res.send(zipBuf);
    } else {
      const first = results[0];
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${first.downloadFileName}"`
      );
      res.setHeader('X-Pdf-Url', first.pdfPath);
      res.setHeader('X-Pdf-Path', first.pdfPath);
      res.send(first.pdfBuffer);
    }
  } catch (error) {
    const message = getReadableErrorMessage(error);
    logAppError('ContractController.bulkLabor', error);
    res.status(500).json({
      error: 'Error al generar contratos',
      message,
    });
  }
};
