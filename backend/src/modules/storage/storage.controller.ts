/**
 * API para URLs firmadas de Storage (PDFs y otros objetos).
 */

import { Request, Response } from 'express';
import {
  createSignedUrlForStoredUrl,
  validateSignedStoragePathForTenant,
} from '../../core/storage/storageSignedUrl.service';
import { parseStoredUrl } from '../../core/storage/localStorage.service';
import { logAppWarn } from '../../core/logging/logger';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Error desconocido';
}

/**
 * POST /storage/signed-url
 * Body: { url: string }
 * Respuesta: { signedUrl: string, expiresIn: number }
 */
export async function postSignedStorageUrlHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const organizationId =
      typeof req.organizationId === 'string' ? req.organizationId.trim() : '';
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message:
          'Debes pertenecer a una organización. Envía X-Organization-Id o únete a una organización.',
      });
      return;
    }

    const body = req.body as { url?: string };
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    if (!url) {
      res.status(400).json({
        error: 'Validation error',
        message: 'url es requerida',
      });
      return;
    }

    const parsed = parseStoredUrl(url);
    if (!parsed) {
      res.status(400).json({
        error: 'No se pudo firmar URL',
        message: 'URL de almacenamiento no válida',
      });
      return;
    }

    const tenantCheck = validateSignedStoragePathForTenant(
      parsed.path,
      organizationId
    );
    if (!tenantCheck.ok) {
      const userId =
        typeof req.user?.id === 'string' ? req.user.id : '(anonymous)';
      logAppWarn(
        'storage.signedUrl.tenantDenied',
        'Signed URL denied: path not owned by organization',
        {
          userId,
          organizationId,
          path:
            parsed.path.length > 512
              ? `${parsed.path.slice(0, 512)}…`
              : parsed.path,
          reason: tenantCheck.reason,
        }
      );
      res.status(403).json({
        error: 'Forbidden',
        message:
          'Access denied: resource does not belong to your organization',
      });
      return;
    }

    const result = await createSignedUrlForStoredUrl(url);
    if (!result.ok) {
      const status = result.code === 'parse' || result.code === 'policy' ? 400 : 502;
      res.status(status).json({
        error: 'No se pudo firmar URL',
        message: result.error,
      });
      return;
    }

    res.json({
      signedUrl: result.signedUrl,
      expiresIn: result.expiresIn,
    });
  } catch (error) {
    const message = getReadableErrorMessage(error);
    console.error('[StorageController] POST signed-url:', message);
    res.status(500).json({
      error: 'Error interno',
      message,
    });
  }
}
