/**
 * Autenticación con Cloudflare Access.
 * Deja `req.user = { id, email }`, donde `id` es la fila de `users`.
 */

import { Request, Response, NextFunction } from "express";
import { ApiError, isApiError, sendApiError } from "../http/apiError";
import { ErrorCodes } from "../http/errorCodes";
import { logAppError, logAppWarn } from "../logging/logger";
import {
  IdentityProviderUnavailableError,
  InvalidIdentityError,
  readAccessToken,
  verifyAccessToken,
} from "./accessToken";
import { resolveAccessUser } from "./accessUser.service";
import { readAuthConfig } from "./authConfig";

async function readVerifiedEmail(req: Request): Promise<string> {
  const { config, errors } = readAuthConfig();
  if (!config) {
    throw new Error(`Configuración de acceso inválida: ${errors.join(" ")}`);
  }
  if (config.mode === "dev") return config.email;

  const token = readAccessToken(req);
  if (!token) throw new InvalidIdentityError("Petición sin token de Cloudflare Access");
  return verifyAccessToken(token, config);
}

function toAuthApiError(err: unknown): ApiError {
  if (isApiError(err)) return err;
  if (err instanceof InvalidIdentityError) {
    logAppWarn("auth", err.message);
    return new ApiError(
      401,
      ErrorCodes.UNAUTHORIZED,
      "Tu sesión no es válida o ya venció. Vuelve a entrar."
    );
  }
  logAppError("auth", err);
  if (err instanceof IdentityProviderUnavailableError) {
    return new ApiError(
      503,
      ErrorCodes.AUTH_UNAVAILABLE,
      "No se pudo verificar tu identidad con Cloudflare. Intenta de nuevo en un momento."
    );
  }
  return ApiError.internalSafe();
}

export async function authenticateUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    req.user = await resolveAccessUser(await readVerifiedEmail(req));
  } catch (err) {
    sendApiError(res, toAuthApiError(err));
    return;
  }
  next();
}
