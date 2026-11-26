/**
 * URLs firmadas para objetos en Supabase Storage (bucket público o privado).
 * Las URLs públicas guardadas en BD no expiran; las firmadas sí → mitiga enlaces eternos y 403 en buckets privados.
 */

import { supabase } from '../supabase/client';
import { logAppError, logAppWarn } from '../logging/logger';

const DEFAULT_TTL_SEC = Math.min(
  Math.max(60, parseInt(process.env.STORAGE_SIGNED_URL_TTL_SECONDS ?? '3600', 10) || 3600),
  60 * 60 * 24 * 7
);

function allowedBuckets(): Set<string> {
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

/**
 * Extrae bucket y path de una URL pública de Storage.
 * Formato: https://<project>.supabase.co/storage/v1/object/public/<bucket>/<path>
 */
export function parseSupabasePublicStorageUrl(
  fullUrl: string
): { bucket: string; path: string } | null {
  const base = process.env.SUPABASE_URL?.trim();
  if (!base) return null;

  let u: URL;
  let expectedHost: string;
  try {
    u = new URL(fullUrl);
    expectedHost = new URL(base).hostname;
  } catch {
    logAppWarn('storage.signedUrl', 'URL inválida al parsear Storage', {});
    return null;
  }

  if (u.hostname !== expectedHost) {
    logAppWarn(
      'storage.signedUrl',
      'hostname de URL no coincide con SUPABASE_URL',
      { host: u.hostname }
    );
    return null;
  }

  const m = u.pathname.match(/\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/);
  if (!m) return null;

  const bucket = m[1];
  const path = m[2]
    .split('/')
    .map((seg) => {
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    })
    .join('/');

  return { bucket, path };
}

export type SignedUrlResult =
  | { ok: true; signedUrl: string; expiresIn: number }
  | { ok: false; error: string; code: 'parse' | 'policy' | 'storage' };

/**
 * Multi-tenant: el objeto debe vivir bajo prefijos que incluyen organizationId.
 * - Caso A: primer segmento es la org (p. ej. `{org}/CO-2026-0001.pdf`, `{org}/workers/...`).
 * - Caso B: segundo segmento es la org (p. ej. `payroll-receipts/{org}/...`, `subcontract-receipts/{org}/...`).
 */
export function isPathOwnedByOrganization(
  path: string,
  organizationId: string
): boolean {
  const org = organizationId.trim();
  if (!org || !path.trim()) {
    return false;
  }
  const segments = path.split('/');
  if (segments.length < 2) {
    return false;
  }
  return segments[0] === org || segments[1] === org;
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
  const segments = trimmed.split('/');
  if (segments.length < 2) {
    return { ok: false, reason: 'segments' };
  }
  if (segments.some((s) => s === '..')) {
    return { ok: false, reason: 'path_traversal' };
  }
  const org = organizationId.trim();
  if (!org) {
    return { ok: false, reason: 'ownership' };
  }
  if (!isPathOwnedByOrganization(trimmed, org)) {
    return { ok: false, reason: 'ownership' };
  }
  return { ok: true };
}

/**
 * Genera URL firmada para una URL pública de Storage ya persistida.
 */
export async function createSignedUrlForPublicStorageUrl(
  fullUrl: string,
  expiresInSeconds: number = DEFAULT_TTL_SEC
): Promise<SignedUrlResult> {
  const parsed = parseSupabasePublicStorageUrl(fullUrl);
  if (!parsed) {
    logAppWarn('storage.pdfAccess', 'No se pudo parsear URL de Storage', {
      urlLen: String(fullUrl?.length ?? 0),
    });
    return { ok: false, error: 'URL de almacenamiento no válida', code: 'parse' };
  }

  const { bucket, path } = parsed;
  const allow = allowedBuckets();
  if (!allow.has(bucket)) {
    logAppWarn('storage.pdfAccess', 'Bucket no permitido para URL firmada', {
      bucket,
    });
    return { ok: false, error: 'Bucket no permitido', code: 'policy' };
  }

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, expiresInSeconds);

  if (error || !data?.signedUrl) {
    logAppError('storage.pdfAccess', error ?? new Error('signedUrl vacío'), {
      bucket,
      pathPrefix: path.slice(0, 64),
    });
    return {
      ok: false,
      error: error?.message ?? 'No se pudo generar URL firmada',
      code: 'storage',
    };
  }

  return {
    ok: true,
    signedUrl: data.signedUrl,
    expiresIn: expiresInSeconds,
  };
}
