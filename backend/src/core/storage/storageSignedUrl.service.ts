/**
 * Enlaces firmados (HMAC-SHA256) para archivos en disco.
 * Las URLs guardadas en BD (`/files/...`) no dan acceso por sí solas; las firmadas expiran.
 */

import { createHmac, timingSafeEqual } from 'crypto';
import { logAppError, logAppWarn } from '../logging/logger';
import {
  buildStoredUrl,
  parseStoredUrl,
  resolveExistingFile,
  PAYROLL_RECEIPTS_PATH_PREFIX,
  SUBCONTRACT_RECEIPTS_PATH_PREFIX,
} from './localStorage.service';

const DEFAULT_TTL_SEC = Math.min(
  Math.max(60, parseInt(process.env.STORAGE_SIGNED_URL_TTL_SECONDS ?? '3600', 10) || 3600),
  60 * 60 * 24 * 7
);

function signingSecret(): string {
  const secret = process.env.FILES_SIGNING_SECRET ?? '';
  if (secret.length < 32) {
    throw new Error('FILES_SIGNING_SECRET es obligatorio (mínimo 32 caracteres)');
  }
  return secret;
}

// El proceso no arranca sin secreto. En pruebas se exige al firmar o verificar.
if (process.env.NODE_ENV !== 'test') {
  signingSecret();
}

export function allowedBuckets(): Set<string> {
  const raw = process.env.STORAGE_ALLOWED_BUCKETS?.trim();
  if (raw) {
    return new Set(
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
  }
  return new Set(['contracts']);
}

function computeSignature(bucket: string, path: string, exp: number): Buffer {
  // JSON evita ambigüedad entre los límites de bucket, ruta y expiración.
  return createHmac('sha256', signingSecret())
    .update(JSON.stringify([bucket, path, exp]))
    .digest();
}

/** `/backend/files/<bucket>/<ruta>?exp=<unix>&sig=<hmac>` */
export function buildSignedFileUrl(bucket: string, path: string, exp: number): string {
  const prefix = (process.env.FILES_PUBLIC_PREFIX ?? '/backend').trim().replace(/\/+$/, '');
  const sig = computeSignature(bucket, path, exp).toString('hex');
  return `${prefix}${buildStoredUrl(bucket, path)}?exp=${exp}&sig=${sig}`;
}

export function verifyFileSignature(
  bucket: string,
  path: string,
  exp: unknown,
  sig: unknown,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): boolean {
  if (typeof exp !== 'string' || !/^\d{1,12}$/.test(exp)) return false;
  if (typeof sig !== 'string' || !/^[0-9a-f]{64}$/.test(sig)) return false;
  const expiresAt = Number(exp);
  const valid = timingSafeEqual(Buffer.from(sig, 'hex'), computeSignature(bucket, path, expiresAt));
  return valid && expiresAt > nowSeconds;
}

export type SignedUrlResult =
  | { ok: true; signedUrl: string; expiresIn: number }
  | { ok: false; error: string; code: 'parse' | 'policy' | 'storage' };

/**
 * Organización dueña de una ruta, solo para las formas conocidas:
 * `{org}/...`, `payroll-receipts/{org}/...` y `subcontract-receipts/{org}/...`.
 */
export function getPathOwnerOrganizationId(path: string): string | null {
  const segments = path.split('/');
  const prefixed =
    segments[0] === PAYROLL_RECEIPTS_PATH_PREFIX ||
    segments[0] === SUBCONTRACT_RECEIPTS_PATH_PREFIX;
  const index = prefixed ? 1 : 0;
  if (segments.length < index + 2) return null;
  return segments[index] || null;
}

export function isPathOwnedByOrganization(
  path: string,
  organizationId: string
): boolean {
  const org = organizationId.trim();
  return !!org && getPathOwnerOrganizationId(path) === org;
}

export type StoragePathTenantValidation =
  | { ok: true }
  | { ok: false; reason: 'empty' | 'path_traversal' | 'segments' | 'ownership' };

/**
 * Validaciones previas a firmar: path seguro y pertenencia a la organización.
 */
export function validateSignedStoragePathForTenant(
  path: string,
  organizationId: string
): StoragePathTenantValidation {
  const trimmed = path.trim();
  if (!trimmed) {
    return { ok: false, reason: 'empty' };
  }
  if (trimmed.includes('..')) {
    return { ok: false, reason: 'path_traversal' };
  }
  if (trimmed.split('/').length < 2) {
    return { ok: false, reason: 'segments' };
  }
  if (!isPathOwnedByOrganization(trimmed, organizationId)) {
    return { ok: false, reason: 'ownership' };
  }
  return { ok: true };
}

/**
 * Genera el enlace firmado para una URL `/files/...` ya persistida.
 * No comprueba organización: el llamador debe usar validateSignedStoragePathForTenant.
 */
export async function createSignedUrlForStoredUrl(
  storedUrl: string,
  expiresInSeconds: number = DEFAULT_TTL_SEC
): Promise<SignedUrlResult> {
  const parsed = parseStoredUrl(storedUrl);
  if (!parsed) {
    logAppWarn('storage.pdfAccess', 'No se pudo parsear URL de Storage', {
      urlLen: String(storedUrl?.length ?? 0),
    });
    return { ok: false, error: 'URL de almacenamiento no válida', code: 'parse' };
  }

  const { bucket, path } = parsed;
  if (!allowedBuckets().has(bucket)) {
    logAppWarn('storage.pdfAccess', 'Bucket no permitido para URL firmada', {
      bucket,
    });
    return { ok: false, error: 'Bucket no permitido', code: 'policy' };
  }

  try {
    if (!(await resolveExistingFile(bucket, path))) {
      return { ok: false, error: 'Archivo no encontrado', code: 'storage' };
    }
    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    return {
      ok: true,
      signedUrl: buildSignedFileUrl(bucket, path, exp),
      expiresIn: expiresInSeconds,
    };
  } catch (error) {
    logAppError('storage.pdfAccess', error instanceof Error ? error : new Error(String(error)), {
      bucket,
      pathPrefix: path.slice(0, 64),
    });
    return { ok: false, error: 'No se pudo generar URL firmada', code: 'storage' };
  }
}
