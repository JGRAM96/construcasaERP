/**
 * Template Upload Controller
 * Flujo: DOCX → HTML (canónico) → ContractTemplateCustom + variables JSON.
 * POST /contracts/templates/upload - Subir DOCX y obtener preview (html, variables)
 * POST /contracts/templates - Crear plantilla (version = 1)
 * GET /contracts/templates - Listar
 * GET /contracts/templates/:id - Detalle (HTML + variables, edición)
 * PATCH /contracts/templates/:id - Actualizar (version++)
 */

import { Request, Response } from 'express';
import { CustomTemplateType } from '@prisma/client';
import { prisma } from '../../../core/db/prisma';
import { ApiError, sendApiError, toSafeApiError } from '../../../core/http/apiError';
import { logAppError } from '../../../core/logging/logger';
import { parseTemplateVariables } from '../services/contractVariables.service';
import { convertDocxToTemplate } from '../services/templateUpload.service';

/** Normaliza `variables` del body: obligatorio en creación; array de strings. */
function parseVariablesArray(body: unknown): string[] | null {
  if (!body || typeof body !== 'object' || !('variables' in body)) {
    return null;
  }
  const raw = (body as { variables: unknown }).variables;
  if (!Array.isArray(raw)) {
    return null;
  }
  return raw
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim())
    .filter(Boolean);
}

/**
 * POST /contracts/templates/upload
 * Body: { fileBase64: string }
 * Response: { html: string, variables: string[] }
 */
export async function uploadTemplate(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const fileBase64 = req.body?.fileBase64?.trim();
    if (!fileBase64) {
      sendApiError(res, ApiError.validation('fileBase64 es requerido'));
      return;
    }

    let buffer: Buffer;
    try {
      buffer = Buffer.from(fileBase64, 'base64');
    } catch {
      sendApiError(res, ApiError.validation('fileBase64 no es base64 válido'));
      return;
    }

    if (buffer.length === 0) {
      sendApiError(res, ApiError.validation('El archivo está vacío'));
      return;
    }

    const { html, variables } = await convertDocxToTemplate(buffer);

    res.json({ html, variables });
  } catch (error) {
    logAppError('TemplateUpload.uploadTemplate', error);
    sendApiError(res, toSafeApiError(error));
  }
}

function templateJson(t: {
  id: string;
  type: CustomTemplateType;
  name: string;
  html: string;
  variables: unknown;
  version: number;
  createdAt: Date | null;
}) {
  return {
    id: t.id,
    type: t.type,
    name: t.name,
    html: t.html,
    variables: t.variables as string[],
    version: t.version,
    createdAt: t.createdAt,
  };
}

function parseTemplateTypeFromBody(body: unknown): CustomTemplateType | null {
  if (!body || typeof body !== 'object' || !('type' in body)) {
    return null;
  }
  const raw = (body as { type: unknown }).type;
  if (raw === 'contract' || raw === 'receipt') {
    return raw;
  }
  return null;
}

/** Query ?type=contract|receipt — sin parámetro: solo contratos (compatibilidad). */
function parseTemplateTypeFromQuery(q: unknown): CustomTemplateType | 'all' {
  if (typeof q !== 'string') {
    return 'contract';
  }
  const t = q.trim();
  if (t === 'contract' || t === 'receipt') {
    return t;
  }
  if (t === 'all') {
    return 'all';
  }
  return 'contract';
}

/**
 * POST /contracts/templates
 * Body: { name: string, html: string, variables?: string[] }
 * Si no envías `variables`, se infieren del HTML con `{{...}}`.
 */
export async function saveTemplate(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      sendApiError(
        res,
        ApiError.organizationRequired('Debes pertenecer a una organización.')
      );
      return;
    }

    const { name, html } = req.body ?? {};

    const nameStr = typeof name === 'string' ? name.trim() : '';
    const htmlStr = typeof html === 'string' ? html.trim() : '';

    if (!nameStr) {
      sendApiError(res, ApiError.validation('name es requerido'));
      return;
    }

    if (!htmlStr) {
      sendApiError(res, ApiError.validation('html es requerido'));
      return;
    }

    const bodyObj = req.body ?? {};
    const hasVariablesKey =
      bodyObj &&
      typeof bodyObj === 'object' &&
      'variables' in (bodyObj as object);

    let variablesArr: string[];
    if (hasVariablesKey) {
      const parsed = parseVariablesArray(req.body);
      if (parsed === null) {
        sendApiError(
          res,
          ApiError.validation('variables debe ser un array de strings')
        );
        return;
      }
      variablesArr = parsed;
    } else {
      variablesArr = parseTemplateVariables(htmlStr);
    }

    const templateType = parseTemplateTypeFromBody(req.body) ?? 'contract';

    const template = await prisma.contractTemplateCustom.create({
      data: {
        organizationId,
        type: templateType,
        name: nameStr,
        html: htmlStr,
        variables: variablesArr,
        version: 1,
      },
    });

    res.status(201).json({
      template: templateJson(template),
    });
  } catch (error) {
    logAppError('TemplateUpload.saveTemplate', error);
    sendApiError(res, toSafeApiError(error));
  }
}

/**
 * GET /contracts/templates
 */
export async function listTemplates(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      sendApiError(
        res,
        ApiError.organizationRequired('Debes pertenecer a una organización.')
      );
      return;
    }

    const typeQ = parseTemplateTypeFromQuery(req.query.type);
    const where =
      typeQ === 'all'
        ? { organizationId }
        : { organizationId, type: typeQ };

    const templates = await prisma.contractTemplateCustom.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        type: true,
        name: true,
        variables: true,
        version: true,
        createdAt: true,
      },
    });

    res.json({
      templates: templates.map((t) => ({
        id: t.id,
        type: t.type,
        name: t.name,
        variables: t.variables as string[],
        version: t.version,
        createdAt: t.createdAt,
      })),
    });
  } catch (error) {
    logAppError('TemplateUpload.listTemplates', error);
    sendApiError(res, toSafeApiError(error));
  }
}

/**
 * GET /contracts/templates/:id
 */
export async function getTemplateById(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      sendApiError(
        res,
        ApiError.organizationRequired('Debes pertenecer a una organización.')
      );
      return;
    }

    const { id } = req.params;
    if (!id || id === 'upload') {
      sendApiError(res, ApiError.validation('id inválido'));
      return;
    }

    const template = await prisma.contractTemplateCustom.findFirst({
      where: { id, organizationId },
    });

    if (!template) {
      sendApiError(res, ApiError.notFound('Plantilla no encontrada'));
      return;
    }

    res.json({ template: templateJson(template) });
  } catch (error) {
    logAppError('TemplateUpload.getTemplateById', error);
    sendApiError(res, toSafeApiError(error));
  }
}

/**
 * PATCH /contracts/templates/:id
 * Body opcional: { name?, html?, variables? } — al menos uno; version += 1
 */
export async function updateTemplate(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      sendApiError(
        res,
        ApiError.organizationRequired('Debes pertenecer a una organización.')
      );
      return;
    }

    const { id } = req.params;
    if (!id || id === 'upload') {
      sendApiError(res, ApiError.validation('id inválido'));
      return;
    }

    const existing = await prisma.contractTemplateCustom.findFirst({
      where: { id, organizationId },
    });

    if (!existing) {
      sendApiError(res, ApiError.notFound('Plantilla no encontrada'));
      return;
    }

    const body = req.body ?? {};
    const nameIn = typeof body.name === 'string' ? body.name.trim() : '';
    const htmlIn = typeof body.html === 'string' ? body.html.trim() : '';
    const hasName = nameIn.length > 0;
    const hasHtml = htmlIn.length > 0;
    const hasVariablesKey = 'variables' in body;
    const typeIn = parseTemplateTypeFromBody(body);
    const hasTypeKey = body && typeof body === 'object' && 'type' in body;

    if (!hasName && !hasHtml && !hasVariablesKey && !hasTypeKey) {
      sendApiError(
        res,
        ApiError.validation('Envía al menos uno: name, html, variables o type')
      );
      return;
    }

    if (hasTypeKey && typeIn === null) {
      sendApiError(
        res,
        ApiError.validation('type debe ser contract o receipt')
      );
      return;
    }

    let variablesPayload: string[] | undefined;
    if (hasVariablesKey) {
      const parsed = parseVariablesArray({ variables: body.variables });
      if (parsed === null) {
        sendApiError(
          res,
          ApiError.validation('variables debe ser un array de strings')
        );
        return;
      }
      variablesPayload = parsed;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.contractTemplateVersion.create({
        data: {
          templateId: id,
          html: existing.html,
        },
      });

      return tx.contractTemplateCustom.update({
        where: { id, organizationId },
        data: {
          ...(hasName ? { name: nameIn } : {}),
          ...(hasHtml ? { html: htmlIn } : {}),
          ...(variablesPayload !== undefined ? { variables: variablesPayload } : {}),
          ...(typeIn !== null ? { type: typeIn } : {}),
          version: { increment: 1 },
        },
      });
    });

    res.json({ template: templateJson(updated) });
  } catch (error) {
    logAppError('TemplateUpload.updateTemplate', error);
    sendApiError(res, toSafeApiError(error));
  }
}
