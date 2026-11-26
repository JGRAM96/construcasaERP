/**
 * Validación de placeholders `{{clave}}` y rutas `{{a.b.c}}` frente a un objeto de variables.
 */

import { sanitizeTemplateVariable } from "./templateVariableSanitize";

/**
 * Extrae los nombres de variable de una plantilla (contenido entre `{{` y `}}`).
 * Aplica saneamiento para ignorar HTML accidental (p. ej. Word → `{{<a>worker.name</a>}}`).
 */
export function extractTemplateVariables(template: string): string[] {
  const matches = [...template.matchAll(/\{\{(.*?)\}\}/g)];
  const keys = matches.map((m) => sanitizeTemplateVariable(m[1] ?? ""));
  return [...new Set(keys.filter(Boolean))];
}

/**
 * Comprueba que cada variable referenciada en la plantilla exista y no sea `null`/`undefined`.
 *
 * @param template HTML o texto con tokens `{{...}}`
 * @param variables Objeto de contexto (anidado o plano); claves con puntos se resuelven como ruta
 */
export function validateTemplateVariables(
  template: string,
  variables: Record<string, unknown>
): { valid: boolean; missing: string[] } {
  const keys = extractTemplateVariables(template);

  const missing: string[] = [];

  for (const key of keys) {
    if (!key) {
      continue;
    }
    const path = key.split(".").filter(Boolean);
    const value = path.reduce<unknown>((acc, k) => {
      if (acc === null || acc === undefined) return undefined;
      if (typeof acc !== 'object') return undefined;
      return (acc as Record<string, unknown>)[k];
    }, variables);

    if (value === undefined || value === null) {
      missing.push(key);
    }
  }

  return {
    valid: missing.length === 0,
    missing,
  };
}
