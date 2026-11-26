/**
 * Motor de plantillas para contratos: `{{clave}}` y rutas anidadas `{{worker.name}}`, `{{salary.daily}}`.
 */

import { semanticFallbackForTemplatePath } from "./contractTemplateFallbacks";
import { sanitizeTemplateVariable } from "./templateVariableSanitize";

const TEMPLATE_TOKEN = /\{\{(.*?)\}\}/g;

/** Valor mostrado cuando el token no tiene dato en el contexto (tolerante a plantillas incompletas). */
export const MISSING_TEMPLATE_PLACEHOLDER = "__________";

function formatLeafValue(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'object') {
    // Evita "[object Object]" si se apunta a un objeto intermedio por error
    return '';
  }
  return String(value);
}

/**
 * Resuelve `a.b.c` sobre un objeto anidado (solo propiedades propias por nombre de clave).
 */
function resolvePath(root: unknown, segments: string[]): unknown {
  return segments.reduce<unknown>((acc, k) => {
    if (acc === null || acc === undefined) return undefined;
    if (typeof acc !== 'object') return undefined;
    return (acc as Record<string, unknown>)[k];
  }, root);
}

/**
 * Sustituye `{{...}}` en la plantilla. Las claves pueden ser anidadas con puntos.
 *
 * @example
 * renderTemplate("Hola {{worker.name}}, salario {{salary.daily}}", {
 *   worker: { name: "Juan" },
 *   salary: { daily: 500 },
 * });
 */
export function renderTemplate(template: string, variables: Record<string, unknown>): string {
  return template.replace(TEMPLATE_TOKEN, (_, rawKey: string) => {
    const cleanKey = sanitizeTemplateVariable(rawKey);
    const path = cleanKey.split(".").filter(Boolean);
    if (path.length === 0) return "";
    const value = resolvePath(variables, path);
    if (value === undefined || value === null) {
      return semanticFallbackForTemplatePath(path);
    }
    return formatLeafValue(value);
  });
}
