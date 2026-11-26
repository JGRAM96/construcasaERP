/**
 * Construcasa ERP (copia interna de Tuvia).
 * NEXT_PUBLIC_INTERNAL_MODE (por defecto activo): sin planes, sin Stripe, sin landing ni registro.
 * NEXT_PUBLIC_MODULE_PAYROLL (por defecto apagado): nómina oculta.
 */
export const INTERNAL_MODE =
  (process.env.NEXT_PUBLIC_INTERNAL_MODE ?? "").trim().toLowerCase() !== "false";

export const PAYROLL_ENABLED =
  (process.env.NEXT_PUBLIC_MODULE_PAYROLL ?? "").trim().toLowerCase() === "true";

/**
 * URL del backend. En el navegador: ruta pública (p. ej. "/backend", mismo dominio).
 * En servidor (middleware, route handlers): INTERNAL_API_URL (p. ej. "http://api:3001").
 */
export function resolveApiUrl(): string {
  const pub = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
  if (typeof window === "undefined") {
    return process.env.INTERNAL_API_URL || pub;
  }
  return pub;
}
