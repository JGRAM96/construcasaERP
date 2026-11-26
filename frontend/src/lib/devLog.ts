/**
 * Evita ruido y fugas en producción (cookies, tokens, cuerpos de API).
 * En producción: sin logs salvo errores estructurados vía `edgeErrorLog`.
 */

const isProd = process.env.NODE_ENV === "production";

export function devLog(...args: unknown[]): void {
  if (isProd) return;
  console.log(...args);
}

/** Error en Edge Middleware: una línea JSON, sin tokens ni body. */
export function edgeErrorLog(
  scope: string,
  message: string,
  extra?: Record<string, string | number | boolean | null | undefined>
): void {
  console.error(
    JSON.stringify({
      scope,
      message,
      ...extra,
      ts: new Date().toISOString(),
    })
  );
}
