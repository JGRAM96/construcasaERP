/**
 * Normaliza el contenido dentro de `{{ }}` cuando Word u otro HTML inserta etiquetas
 * o entidades dentro del placeholder (p. ej. `{{<strong>worker.name</strong>}}`).
 */

export function sanitizeTemplateVariable(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/\u00a0/g, " ")
    /** NBSP u otros espacios antes/después del punto (p. ej. `worker\u00a0.name`) */
    .replace(/\s*\.\s*/g, ".")
    .trim();
}
