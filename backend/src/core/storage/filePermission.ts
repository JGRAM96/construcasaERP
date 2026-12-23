/**
 * Qué permiso hace falta para ver un archivo, según su ruta en disco.
 */

import type { RequestHandler } from 'express';
import { asAuthorizationGuard } from '../middleware/authorizationGuard';
import { hasPermission, type PermissionSubject } from '../middleware/requirePermission';
import { ApiError, sendApiError } from '../http/apiError';
import { logAppWarn } from '../logging/logger';
import {
  parseStoredUrl,
  PAYROLL_RECEIPTS_PATH_PREFIX,
  SUBCONTRACT_RECEIPTS_PATH_PREFIX,
} from './localStorage.service';

/** `{prefijo}/{org}/...` */
const RESOURCE_BY_PREFIX = new Map([
  [PAYROLL_RECEIPTS_PATH_PREFIX, 'payroll'],
  [SUBCONTRACT_RECEIPTS_PATH_PREFIX, 'subcontracts'],
]);

/** `{org}/{carpeta}/...` */
const RESOURCE_BY_FOLDER = new Map([
  ['workers', 'worker_documents'], // INE, NSS, constancia fiscal y contratos firmados
  ['estimations', 'estimations'],
  ['orders-invoices', 'orders'],
  ['supplier-payment-receipts', 'orders'],
]);

/** Lo no reconocido se trata como contrato, que solo ve el administrador. */
export function resourceForFilePath(path: string): string {
  const [first = '', second = ''] = path.split('/');
  return RESOURCE_BY_PREFIX.get(first) ?? RESOURCE_BY_FOLDER.get(second) ?? 'contracts';
}

export function canViewFile(subject: PermissionSubject, path: string): Promise<boolean> {
  return hasPermission(subject, resourceForFilePath(path), 'canView');
}

/** POST /storage/signed-url: no se firma lo que el puesto no puede ver. */
export const requireStoredUrlPermission: RequestHandler = asAuthorizationGuard(
  async (req, res, next) => {
    const url: unknown = (req.body as { url?: unknown } | undefined)?.url;
    const parsed = typeof url === 'string' ? parseStoredUrl(url.trim()) : null;
    // Sin una ruta válida el controlador responde 400; no se firma nada.
    if (parsed && !(await canViewFile(req, parsed.path))) {
      logAppWarn('storage.signedUrl.denied', 'Puesto sin permiso para el archivo', {
        userId: req.user?.id,
        resource: resourceForFilePath(parsed.path),
      });
      sendApiError(res, ApiError.forbidden('No tienes permiso para ver este archivo.'));
      return;
    }
    next();
  }
);
