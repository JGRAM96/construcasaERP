/**
 * Logging seguro por entorno: sin volcado de bodies, tokens ni cookies en producción.
 */

export const isProduction = process.env.NODE_ENV === "production";

/**
 * Logs de depuración (bodies, pipeline). Silenciados en producción salvo `LOG_VERBOSE=true`.
 */
export function devVerbose(...args: unknown[]): void {
  if (isProduction && process.env.LOG_VERBOSE !== "true") return;
  console.log(...args);
}

export function devVerboseWarn(...args: unknown[]): void {
  if (isProduction && process.env.LOG_VERBOSE !== "true") return;
  console.warn(...args);
}

type SafeErrorExtra = Record<string, string | number | boolean | null | undefined>;

/**
 * Errores de aplicación: en producción una línea JSON (mensaje + metadatos seguros, sin stack en JSON).
 */
export function logAppError(
  scope: string,
  error: unknown,
  extra?: SafeErrorExtra
): void {
  const message = error instanceof Error ? error.message : String(error);
  if (isProduction) {
    console.error(
      JSON.stringify({
        level: "error",
        scope,
        message,
        ...extra,
        ts: new Date().toISOString(),
      })
    );
  } else {
    console.error(`[${scope}]`, error);
    if (error instanceof Error && error.stack) {
      console.error(error.stack);
    }
  }
}

export function logAppWarn(
  scope: string,
  message: string,
  extra?: SafeErrorExtra
): void {
  if (isProduction) {
    console.warn(
      JSON.stringify({
        level: "warn",
        scope,
        message,
        ...extra,
        ts: new Date().toISOString(),
      })
    );
  } else {
    console.warn(`[${scope}]`, message, extra ?? "");
  }
}

export function logAppInfo(
  scope: string,
  message: string,
  extra?: SafeErrorExtra
): void {
  console.log(
    JSON.stringify({
      level: "info",
      scope,
      message,
      ...extra,
      ts: new Date().toISOString(),
    })
  );
}

/** Inicio / bootstrap: en producción solo mensajes mínimos. */
export function logStartupInfo(message: string): void {
  if (isProduction) {
    console.log(
      JSON.stringify({
        level: "info",
        scope: "startup",
        message,
        ts: new Date().toISOString(),
      })
    );
  } else {
    console.log(message);
  }
}
