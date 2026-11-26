/**
 * Fechas legibles para contratos (México): evita ISO en PDF/HTML.
 */

const MONTHS_ES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Convierte YYYY-MM-DD a texto largo en español (p. ej. "17 de abril de 2026").
 * Usa componentes locales para evitar desfases UTC.
 */
export function formatDateSpanish(ymd: string | null | undefined): string {
  if (ymd == null || ymd === "") return "";
  const s = String(ymd).trim();
  if (!YMD.test(s)) return s;
  const [ys, ms, ds] = s.split("-");
  const y = Number(ys);
  const m = Number(ms);
  const d = Number(ds);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return s;
  const dt = new Date(y, m - 1, d);
  if (isNaN(dt.getTime())) return s;
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return s;
  return `${d} de ${MONTHS_ES[m - 1]} de ${y}`;
}

/**
 * Si el valor parece YYYY-MM-DD, devuelve formato español; si no, el texto tal cual (trim).
 * Útil para overrides (`fecha_inicio`, etc.).
 */
export function formatDateSpanishOrPassthrough(raw: string | null | undefined): string {
  if (raw == null) return "";
  const s = String(raw).trim();
  if (s === "") return "";
  if (YMD.test(s)) return formatDateSpanish(s);
  return s;
}
