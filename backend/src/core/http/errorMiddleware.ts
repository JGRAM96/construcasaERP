import type { ErrorRequestHandler, RequestHandler } from "express";
import { OrganizationContextRequiredError } from "../db/organizationContext";
import { RawSqlExecutionBlockedError } from "../db/rawSqlScope";
import { logAppError } from "../logging/logger";
import {
  ApiError,
  isApiError,
  mapPrismaKnownError,
  sendApiError,
} from "./apiError";
import { ErrorCodes } from "./errorCodes";

/**
 * Middleware Express (4 argumentos) — debe registrarse al final de la cadena.
 * Respuestas: `{ code, message, details? }`. No expone stack ni mensajes crudos en 500.
 */
export const apiErrorHandler: ErrorRequestHandler = (
  err,
  req,
  res,
  next
) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  logAppError("express.apiErrorHandler", err, {
    method: req.method,
    path: req.path,
  });

  if (isApiError(err)) {
    sendApiError(res, err);
    return;
  }

  if (err instanceof OrganizationContextRequiredError) {
    sendApiError(
      res,
      new ApiError(
        500,
        ErrorCodes.INTERNAL_ERROR,
        "No se pudo completar la operación. Si el problema continúa, contacta a soporte."
      )
    );
    return;
  }

  if (err instanceof RawSqlExecutionBlockedError) {
    sendApiError(
      res,
      new ApiError(
        500,
        ErrorCodes.INTERNAL_ERROR,
        "No se pudo completar la operación. Si el problema continúa, contacta a soporte."
      )
    );
    return;
  }

  const prismaMapped = mapPrismaKnownError(err);
  if (prismaMapped) {
    sendApiError(res, prismaMapped);
    return;
  }

  sendApiError(res, ApiError.internalSafe());
};

/**
 * Envuelve handlers async para que los rechazos lleguen al `apiErrorHandler`.
 *
 * @example
 * router.get("/x", asyncHandler(async (req, res) => {
 *   throw ApiError.notFound("x");
 * }));
 */
export function asyncHandler(
  fn: (...args: Parameters<RequestHandler>) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
