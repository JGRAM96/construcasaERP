/**
 * Tipos de archivo aceptados en las subidas, detectados por contenido (no por lo que declare el cliente).
 */

/** Tamaño máximo del archivo real (no del texto base64). */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export type UploadKind = 'pdf' | 'jpg' | 'png' | 'gif' | 'webp';

export function detectUploadKind(data: Buffer): UploadKind | null {
  const startsWith = (hex: string) => data.subarray(0, hex.length / 2).toString('hex') === hex;
  if (startsWith('ffd8ff')) return 'jpg';
  if (startsWith('89504e470d0a1a0a')) return 'png';
  if (startsWith('474946383761') || startsWith('474946383961')) return 'gif';
  if (startsWith('52494646') && data.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  // La especificación tolera bytes antes de la cabecera PDF.
  if (data.subarray(0, 1024).includes('%PDF-')) return 'pdf';
  return null;
}
