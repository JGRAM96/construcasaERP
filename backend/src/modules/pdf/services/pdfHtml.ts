/**
 * Convierte texto de contrato (markdown básico) a HTML para plantillas PDF.
 * Los saltos múltiples (≥3) se convierten en <br> explícitos antes del flujo
 * párrafo / <br> simple, para no perder espacio visual (p. ej. bloques de firmas).
 */
export function contractTextToHtml(text: string): string {
  return text
    .replace(/^## (.+)$/gm, "<h2>$1</h2>")
    .replace(/\n{3,}/g, (match) => "<br>".repeat(match.length))
    .replace(/\n\n/g, "</p><p>")
    .replace(/\n/g, "<br>")
    .replace(/^<p>|<\/p>$/g, "");
}
