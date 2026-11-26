/**
 * Template Upload Service
 * Convierte DOCX → HTML con mammoth. El **HTML resultante es la fuente canónica**
 * que se persiste en `ContractTemplateCustom.html`; Word solo es entrada de edición.
 * Variables `{{nombre}}` se detectan con `parseTemplateVariables` sobre ese HTML.
 */

import mammoth from 'mammoth';
import { parseTemplateVariables } from './contractVariables.service';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

export interface UploadResult {
  html: string;
  variables: string[];
}

/**
 * Convierte un buffer DOCX a HTML usando mammoth.
 * @param buffer - Contenido del archivo DOCX
 * @returns HTML y lista de variables detectadas
 */
export async function convertDocxToTemplate(buffer: Buffer): Promise<UploadResult> {
  if (buffer.length > MAX_FILE_SIZE) {
    throw new Error('El archivo no debe superar 5MB');
  }

  const result = await mammoth.convertToHtml({ buffer });
  const html = result.value;

  if (!html?.trim()) {
    throw new Error('El documento no contiene contenido convertible');
  }

  const variables = parseTemplateVariables(html);

  return { html, variables };
}
