/**
 * Permisos por campo: qué datos de una respuesta se ocultan y cuáles no se pueden escribir.
 * Se aplican en la ruta, así cubren todas las respuestas del controlador (también las de alta y edición).
 */

import type { RequestHandler } from 'express';
import { ApiError, sendApiError } from '../http/apiError';
import { hasPermission, type PermissionAction } from './requirePermission';

/** Datos personales, sueldo y documentos del trabajador. */
export const WORKER_PRIVATE_FIELDS = [
  'weeklySalary',
  'rfc',
  'curp',
  'nss',
  'ineUrl',
  'taxCertificateUrl',
  'photoUrl',
  'documents',
] as const;

/** Montos del contrato de la obra. */
export const PROJECT_AMOUNT_FIELDS = [
  'budgetAmount',
  'contractExtensionAmount',
  'contract_amount',
  'totalContractAmount',
  'remainingToBill',
] as const;

/** Copia sin esas claves, a cualquier profundidad. Decimal y Date se dejan intactos. */
export function omitFieldsDeep(value: unknown, fields: ReadonlySet<string>): unknown {
  if (Array.isArray(value)) return value.map((v) => omitFieldsDeep(v, fields));
  if (value === null || typeof value !== 'object') return value;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !fields.has(key))
      .map(([key, v]) => [key, omitFieldsDeep(v, fields)])
  );
}

/** Quita `fields` de la respuesta JSON a quien no tenga `resource.action`. */
export function hideFieldsWithout(
  resource: string,
  action: PermissionAction,
  fields: readonly string[]
): RequestHandler {
  const hidden = new Set(fields);
  return async (req, res, next) => {
    if (!(await hasPermission(req, resource, action))) {
      const json = res.json.bind(res);
      res.json = (body) => json(omitFieldsDeep(body, hidden));
    }
    next();
  };
}

/**
 * Rechaza (403) si el cuerpo trae `fields` y no se tiene `resource.action`.
 * Quien no ve un dato tampoco debe sobrescribirlo a ciegas.
 */
export function rejectFieldsWithout(
  resource: string,
  action: PermissionAction,
  fields: readonly string[]
): RequestHandler {
  return async (req, res, next) => {
    const body: unknown = req.body;
    const sent =
      body !== null && typeof body === 'object'
        ? fields.filter((f) => (body as Record<string, unknown>)[f] !== undefined)
        : [];
    if (sent.length > 0 && !(await hasPermission(req, resource, action))) {
      sendApiError(
        res,
        ApiError.forbidden(`No tienes permiso para modificar: ${sent.join(', ')}.`)
      );
      return;
    }
    next();
  };
}

export const hideWorkerPrivateFields = hideFieldsWithout(
  'worker_documents',
  'canView',
  WORKER_PRIVATE_FIELDS
);
export const hideProjectAmounts = hideFieldsWithout(
  'financial',
  'canView',
  PROJECT_AMOUNT_FIELDS
);
