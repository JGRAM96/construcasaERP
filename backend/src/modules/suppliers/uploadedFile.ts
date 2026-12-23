/**
 * Archivo adjunto en el cuerpo (base64) de facturas, comprobantes y estimaciones.
 */

import { createHash, randomUUID } from 'crypto';
import { ApiError, isApiError } from '../../core/http/apiError';
import { buildStoredUrl, removeFile, saveFile } from '../../core/storage/localStorage.service';
import { detectUploadKind, MAX_UPLOAD_BYTES } from '../../core/storage/fileTypes';

export type UploadedFile = { url: string; sha256: string };

async function storeUpload(
  base64: string,
  folder: string,
  kinds: readonly string[]
): Promise<UploadedFile & { objectPath: string }> {
  const buffer = Buffer.from(base64, 'base64');
  const label = kinds.length === 1 ? 'PDF' : 'archivo';
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw ApiError.validation(`El ${label} no debe superar 10 MB`);
  }
  const kind = detectUploadKind(buffer);
  if (!kind || !kinds.includes(kind)) {
    throw ApiError.validation(
      kinds.length === 1 ? 'El archivo debe ser un PDF' : 'El archivo debe ser PDF, JPG, PNG o WEBP'
    );
  }
  const objectPath = `${folder}/${randomUUID()}.${kind}`;
  const { error } = await saveFile('contracts', objectPath, buffer, { upsert: false });
  if (error) throw error;
  return {
    objectPath,
    url: buildStoredUrl('contracts', objectPath),
    sha256: createHash('sha256').update(buffer).digest('hex'),
  };
}

/**
 * Guarda el archivo (si viene), ejecuta `save` y quita el archivo cuando es seguro que nada lo usa:
 * `save` devolvió `null` / `{ error }` o lanzó un ApiError. Ante otro error (p. ej. conexión cortada
 * al confirmar) se conserva: la base podría haberlo registrado.
 */
export async function withUploadedFile<T>(
  base64: unknown,
  folder: string,
  kinds: readonly string[],
  save: (file: UploadedFile | null) => Promise<T>
): Promise<T> {
  const text = typeof base64 === 'string' ? base64.trim() : '';
  if (!text) return save(null);

  const { objectPath, ...file } = await storeUpload(text, folder, kinds);
  const discard = () => removeFile('contracts', objectPath);
  try {
    const result = await save(file);
    if (result == null || (typeof result === 'object' && 'error' in result)) await discard();
    return result;
  } catch (error) {
    if (isApiError(error)) await discard();
    throw error;
  }
}
