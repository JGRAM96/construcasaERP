/**
 * GET /files/:bucket/* — entrega un archivo con firma vigente a un miembro de la organización dueña.
 * El navegador abre el enlace directo (sin X-Organization-Id): la organización sale de la ruta.
 */

import { Router, Request, RequestHandler, Response } from 'express';
import path from 'path';
import { authenticateUser } from '../../core/auth/auth.middleware';
import { assertOrganizationAccess } from '../../core/organizations/organizationAccess';
import { parseStoredUrl, resolveExistingFile } from '../../core/storage/localStorage.service';
import {
  allowedBuckets,
  getPathOwnerOrganizationId,
  verifyFileSignature,
} from '../../core/storage/storageSignedUrl.service';
import { canViewFile } from '../../core/storage/filePermission';
import { asAuthorizationGuard } from '../../core/middleware/authorizationGuard';
import { logAppError, logAppWarn } from '../../core/logging/logger';

/** Solo estos se muestran en línea; todo lo demás (HTML, SVG…) se descarga como binario. */
const INLINE_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

function reject(res: Response, status: number, message: string): void {
  res.status(status).json({ error: message, message });
}

/** Firma vigente, membresía y puesto (los dos últimos se consultan en cada apertura). */
const authorizeFile: RequestHandler = asAuthorizationGuard(async (req, res, next) => {
  try {
    // req.path llega sin decodificar; parseStoredUrl decodifica una sola vez y valida.
    const parsed = parseStoredUrl(`/files${req.path}`);
    if (!parsed) {
      reject(res, 400, 'Ruta de archivo no válida');
      return;
    }
    const { bucket, path: objectPath } = parsed;

    if (
      !allowedBuckets().has(bucket) ||
      !verifyFileSignature(bucket, objectPath, req.query.exp, req.query.sig)
    ) {
      reject(res, 403, 'Enlace no válido o vencido');
      return;
    }

    const userId = req.user?.id;
    const organizationId = getPathOwnerOrganizationId(objectPath);
    const membership =
      userId && organizationId ? await assertOrganizationAccess(userId, organizationId) : null;
    if (!membership) {
      logAppWarn('storage.files.tenantDenied', 'Archivo denegado: sin membresía', {
        userId: userId ?? '(anonymous)',
      });
      reject(res, 403, 'No tienes acceso a este archivo');
      return;
    }
    if (!(await canViewFile(membership, objectPath))) {
      logAppWarn('storage.files.roleDenied', 'Archivo denegado: puesto sin permiso', { userId });
      reject(res, 403, 'No tienes permiso para ver este archivo');
      return;
    }

    res.locals.file = { bucket, objectPath };
    next();
  } catch (error) {
    logAppError('storage.files', error instanceof Error ? error : new Error(String(error)));
    reject(res, 500, 'No se pudo leer el archivo');
  }
});

async function serveFileHandler(_req: Request, res: Response): Promise<void> {
  try {
    const { bucket, objectPath } = res.locals.file as { bucket: string; objectPath: string };
    const file = await resolveExistingFile(bucket, objectPath);
    if (!file) {
      reject(res, 404, 'Archivo no encontrado');
      return;
    }

    const inlineType = INLINE_TYPES[path.extname(file).toLowerCase()];
    res.setHeader('Content-Type', inlineType ?? 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${inlineType ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(path.basename(file))}`
    );

    // sendFile atiende Range (visor de PDF en iPhone). dotfiles: la ruta ya está validada,
    // pero STORAGE_DIR puede vivir bajo una carpeta que empiece con punto.
    res.sendFile(file, { cacheControl: false, lastModified: false, dotfiles: 'allow' }, (error) => {
      if (!error || res.headersSent) return;
      const status = (error as Error & { status?: number }).status ?? 500;
      res.removeHeader('Content-Disposition');
      res.removeHeader('Content-Type');
      reject(res, status, 'No se pudo leer el archivo');
    });
  } catch (error) {
    logAppError('storage.files', error instanceof Error ? error : new Error(String(error)));
    reject(res, 500, 'No se pudo leer el archivo');
  }
}

export const filesRouter = Router();

filesRouter.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

filesRouter.get('/:bucket/*', authenticateUser, authorizeFile, serveFileHandler);
