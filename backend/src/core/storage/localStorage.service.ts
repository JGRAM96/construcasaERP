/**
 * Almacenamiento de archivos en disco local: `STORAGE_DIR/<bucket>/<ruta>`.
 * En la base de datos se guarda `/files/<bucket>/<ruta>` (cada segmento con encodeURIComponent).
 * Ningún acceso sigue enlaces simbólicos por debajo de `STORAGE_DIR`.
 */

import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import { logAppError } from '../logging/logger';

const STORED_URL_PREFIX = '/files/';

export const PAYROLL_RECEIPTS_PATH_PREFIX = 'payroll-receipts';
export const SUBCONTRACT_RECEIPTS_PATH_PREFIX = 'subcontract-receipts';

export type StorageResult = { error: Error | null };

export function getStorageRoot(): string {
  const configured = process.env.STORAGE_DIR?.trim();
  if (configured) return path.resolve(configured);
  return process.env.NODE_ENV === 'production'
    ? '/data/files'
    : path.resolve(process.cwd(), 'data', 'files');
}

function isSafeSegment(segment: string): boolean {
  // Sin vacíos ni nombres que empiecen con punto (cubre `.`, `..` y temporales),
  // sin separadores, caracteres de control ni restos de doble codificación.
  return (
    segment.length > 0 &&
    !segment.startsWith('.') &&
    !/[/\\\u0000-\u001f\u007f]/.test(segment) &&
    !/%[0-9a-f]{2}/i.test(segment)
  );
}

function isSafeBucket(bucket: string): boolean {
  return /^[a-z0-9][a-z0-9_-]*$/i.test(bucket);
}

/** Segmentos de una ruta de objeto, o null si no es segura. */
export function splitObjectPath(objectPath: string): string[] | null {
  const segments = objectPath.split('/');
  return segments.every(isSafeSegment) ? segments : null;
}

export function buildStoredUrl(bucket: string, objectPath: string): string {
  const segments = splitObjectPath(objectPath);
  if (!isSafeBucket(bucket) || !segments) {
    throw new Error('Ruta de archivo no válida');
  }
  return `${STORED_URL_PREFIX}${bucket}/${segments.map(encodeURIComponent).join('/')}`;
}

/** Inverso de buildStoredUrl. Decodifica una sola vez; cualquier otra forma devuelve null. */
export function parseStoredUrl(
  url: string | null | undefined
): { bucket: string; path: string } | null {
  if (!url || !url.startsWith(STORED_URL_PREFIX) || /[?#]/.test(url)) return null;
  const [bucket, ...encoded] = url.slice(STORED_URL_PREFIX.length).split('/');
  if (!bucket || !isSafeBucket(bucket) || encoded.length === 0) return null;
  const segments: string[] = [];
  for (const part of encoded) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(part);
    } catch {
      return null;
    }
    if (!isSafeSegment(decoded)) return null;
    segments.push(decoded);
  }
  return { bucket, path: segments.join('/') };
}

function errorCode(error: unknown): string {
  return (error as NodeJS.ErrnoException)?.code ?? '';
}

/** Error apto para mostrar al usuario (sin rutas del servidor); el detalle queda en el log. */
function storageError(action: string, error: unknown, objectPath: string): Error {
  logAppError('storage.disk', error instanceof Error ? error : new Error(String(error)), {
    action,
    path: objectPath.slice(0, 200),
  });
  const code = errorCode(error);
  const message =
    code === 'EEXIST'
      ? 'El archivo ya existe'
      : `No se pudo ${action} el archivo${code ? ` (${code})` : ''}`;
  return Object.assign(new Error(message), { code });
}

/** Lanza si algún componente existente entre la raíz y el destino es un enlace simbólico. */
async function assertNoSymlinks(segments: string[]): Promise<void> {
  let current = getStorageRoot();
  for (const segment of segments) {
    current = path.join(current, segment);
    try {
      if ((await fs.lstat(current)).isSymbolicLink()) {
        throw Object.assign(new Error('Enlace simbólico no permitido'), { code: 'ELOOP' });
      }
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return;
      throw error;
    }
  }
}

async function safeLocation(bucket: string, objectPath: string): Promise<string> {
  const segments = splitObjectPath(objectPath);
  if (!isSafeBucket(bucket) || !segments) {
    throw Object.assign(new Error('Ruta de archivo no válida'), { code: 'EINVAL' });
  }
  await assertNoSymlinks([bucket, ...segments]);
  return path.join(getStorageRoot(), bucket, ...segments);
}

/**
 * Escritura atómica: temporal en la misma carpeta y luego rename.
 * Con `upsert: false` se usa link(), que falla si el destino ya existe (sin carrera).
 */
export async function saveFile(
  bucket: string,
  objectPath: string,
  data: Buffer,
  options: { upsert?: boolean } = {}
): Promise<StorageResult> {
  let temporary: string | null = null;
  try {
    const destination = await safeLocation(bucket, objectPath);
    const directory = path.dirname(destination);
    await fs.mkdir(directory, { recursive: true });
    temporary = path.join(directory, `.tmp-${randomUUID()}`);
    const handle = await fs.open(temporary, 'wx');
    try {
      await handle.writeFile(data);
      await handle.sync();
    } finally {
      await handle.close();
    }
    if (options.upsert) {
      await fs.rename(temporary, destination);
      temporary = null;
    } else {
      await fs.link(temporary, destination);
    }
    return { error: null };
  } catch (error) {
    return { error: storageError('guardar', error, objectPath) };
  } finally {
    if (temporary) await fs.rm(temporary, { force: true }).catch(() => undefined);
  }
}

/** Borrar un archivo que ya no existe no es error. */
export async function removeFile(bucket: string, objectPath: string): Promise<StorageResult> {
  try {
    await fs.unlink(await safeLocation(bucket, objectPath));
    return { error: null };
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return { error: null };
    return { error: storageError('eliminar', error, objectPath) };
  }
}

export async function listFiles(
  bucket: string,
  prefix: string
): Promise<StorageResult & { data: Array<{ name: string; isDirectory: boolean }> }> {
  try {
    const entries = await fs.readdir(await safeLocation(bucket, prefix), { withFileTypes: true });
    return {
      data: entries
        .filter((e) => !e.name.startsWith('.'))
        .map((e) => ({ name: e.name, isDirectory: e.isDirectory() })),
      error: null,
    };
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return { data: [], error: null };
    return { data: [], error: storageError('listar', error, prefix) };
  }
}

/** Carpeta de archivos de empresas borradas. Queda fuera de los buckets: no se sirve ni se lista. */
const TRASH_DIR = '.papelera';

/**
 * Mueve a `STORAGE_DIR/.papelera/<org>-<fecha>/` la carpeta de la organización y sus recibos
 * de nómina y subcontrato. No borra nada.
 */
export async function moveOrganizationTreeToTrash(
  bucket: string,
  organizationId: string
): Promise<{ trashPath: string | null; errors: Array<{ path: string; error: Error }> }> {
  // Un id vacío o con `/` movería más de la cuenta.
  if (!isSafeSegment(organizationId)) {
    return { trashPath: null, errors: [{ path: '', error: new Error('Organización no válida') }] };
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const trashPath = path.join(getStorageRoot(), TRASH_DIR, `${organizationId}-${stamp}`);
  const sources: Array<[string, string]> = [
    [organizationId, 'archivos'],
    [`${PAYROLL_RECEIPTS_PATH_PREFIX}/${organizationId}`, PAYROLL_RECEIPTS_PATH_PREFIX],
    [`${SUBCONTRACT_RECEIPTS_PATH_PREFIX}/${organizationId}`, SUBCONTRACT_RECEIPTS_PATH_PREFIX],
  ];
  const errors: Array<{ path: string; error: Error }> = [];
  let moved = false;
  for (const [prefix, name] of sources) {
    try {
      await assertNoSymlinks([TRASH_DIR]);
      const source = await safeLocation(bucket, prefix);
      await fs.mkdir(trashPath, { recursive: true, mode: 0o700 });
      await fs.rename(source, path.join(trashPath, name));
      moved = true;
    } catch (error) {
      if (errorCode(error) === 'ENOENT') continue;
      errors.push({ path: prefix, error: storageError('mover a la papelera', error, prefix) });
    }
  }
  if (!moved) await fs.rmdir(trashPath).catch(() => undefined);
  return { trashPath: moved ? trashPath : null, errors };
}

/** Ruta absoluta de un archivo regular existente, sin enlaces simbólicos; null si no lo hay. */
export async function resolveExistingFile(
  bucket: string,
  objectPath: string
): Promise<string | null> {
  const segments = splitObjectPath(objectPath);
  if (!isSafeBucket(bucket) || !segments) return null;
  try {
    const root = await fs.realpath(getStorageRoot());
    const expected = path.join(root, bucket, ...segments);
    const real = await fs.realpath(expected);
    if (real !== expected || !(await fs.stat(real)).isFile()) return null;
    return real;
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'ELOOP', 'ENAMETOOLONG'].includes(errorCode(error))) return null;
    throw error;
  }
}

/** Lee del disco un archivo a partir de la URL guardada en la base de datos. */
export async function readStoredFile(url: string): Promise<Buffer> {
  const parsed = parseStoredUrl(url);
  const file = parsed ? await resolveExistingFile(parsed.bucket, parsed.path) : null;
  if (!file) throw new Error('Archivo no encontrado en el almacenamiento');
  return fs.readFile(file);
}
