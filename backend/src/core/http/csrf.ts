/**
 * Anti-CSRF: la identidad viaja sola en el navegador (cookie de Cloudflare Access), así que
 * toda petición que escribe debe venir de nuestra propia página.
 */

import type { RequestHandler } from "express";
import { ApiError, sendApiError } from "./apiError";
import { getCorsAllowedOrigins } from "./corsOptions";
import { ErrorCodes } from "./errorCodes";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function requireSameOrigin(): RequestHandler {
  const allowed = new Set(getCorsAllowedOrigins());

  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }
    const origin = req.headers.origin;
    const ok =
      origin !== undefined
        ? allowed.has(origin)
        : req.headers["sec-fetch-site"] === "same-origin";
    if (ok) {
      next();
      return;
    }
    sendApiError(
      res,
      new ApiError(
        403,
        ErrorCodes.ORIGIN_NOT_ALLOWED,
        "Petición rechazada: no viene de la página del sistema."
      )
    );
  };
}
