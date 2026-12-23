import type cors from "cors";
import { logAppWarn } from "../logging/logger";

/** Misma forma que envía el navegador en `Origin` (sin ruta ni barra final). Vacío si no es una URL. */
function normalizeBrowserOrigin(url: string): string {
  try {
    const { origin } = new URL(url.trim());
    return origin === "null" ? "" : origin;
  } catch {
    return "";
  }
}

/**
 * Orígenes permitidos para CORS y para la protección anti-CSRF.
 * - `PUBLIC_URL` y `CORS_ORIGINS` (lista separada por comas).
 * - Si faltan ambas: en no-producción se usan localhost habituales; en producción `FRONTEND_URL` si existe.
 */
export function getCorsAllowedOrigins(): string[] {
  const configured = [
    process.env.PUBLIC_URL ?? "",
    ...(process.env.CORS_ORIGINS ?? "").split(","),
  ]
    .map(normalizeBrowserOrigin)
    .filter(Boolean);
  if (configured.length > 0) {
    return [...new Set(configured)];
  }
  const single = normalizeBrowserOrigin(process.env.FRONTEND_URL ?? "");
  if (single) {
    return [single];
  }
  if (process.env.NODE_ENV !== "production") {
    return [
      "http://localhost:3000",
      "http://localhost:3001",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:3001",
    ].map(normalizeBrowserOrigin);
  }
  logAppWarn(
    "cors",
    "PUBLIC_URL, CORS_ORIGINS and FRONTEND_URL unset in production; browser writes will be blocked",
    {}
  );
  return [];
}

export function buildCorsOptions(): cors.CorsOptions {
  const allowedOrigins = getCorsAllowedOrigins();

  return {
    /**
     * Lista estática: el callback dinámico con `callback(Error)` provoca `next(err)` y 5xx/502 en preflight;
     * `callback(null, false)` hace que el middleware llame a `next()` sin cerrar el OPTIONS.
     */
    origin: allowedOrigins,
    credentials: true,
    /** Preflight debe cerrar con 200 para evitar reintentos agresivos del cliente (requisito operativo). */
    optionsSuccessStatus: 200,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Organization-Id", "Idempotency-Key",
      "x-organization-id",
    ],
    exposedHeaders: [
      "X-Pdf-Url",
      "X-Pdf-Path",
      "X-Contract-Id",
      "X-Contracts-Json",
      "X-Contract-Count",
    ],
  };
}
