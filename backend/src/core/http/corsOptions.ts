import type cors from "cors";
import { logAppWarn } from "../logging/logger";

/** Misma forma que envía el navegador en `Origin` (sin barra final). */
function normalizeBrowserOrigin(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

/**
 * Orígenes permitidos para CORS (navegador).
 * - `CORS_ORIGINS`: lista separada por comas (prioridad).
 * - Si falta: en no-producción se usan localhost habituales; en producción `FRONTEND_URL` si existe.
 */
export function getCorsAllowedOrigins(): string[] {
  const raw = process.env.CORS_ORIGINS?.trim();
  if (raw) {
    return raw
      .split(",")
      .map((o) => normalizeBrowserOrigin(o))
      .filter(Boolean);
  }
  const single = process.env.FRONTEND_URL?.trim();
  if (single) {
    return [normalizeBrowserOrigin(single)];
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
    "CORS_ORIGINS and FRONTEND_URL unset in production; browser origins may be blocked",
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
      "X-Organization-Id",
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
