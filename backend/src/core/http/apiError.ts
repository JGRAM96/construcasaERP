import { Prisma } from "@prisma/client";
import type { Response } from "express";
import { ErrorCodes, type ErrorCode } from "./errorCodes";

/** Cuerpo JSON estándar de error (contrato API). */
export type ApiErrorBody = {
  code: ErrorCode | string;
  message: string;
  details?: Record<string, unknown>;
};

export class ApiError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode | string;
  readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: ErrorCode | string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  toJSON(): ApiErrorBody {
    const body: ApiErrorBody = { code: this.code, message: this.message };
    if (this.details !== undefined && Object.keys(this.details).length > 0) {
      body.details = this.details;
    }
    return body;
  }

  static validation(
    message: string,
    details?: Record<string, unknown>
  ): ApiError {
    return new ApiError(400, ErrorCodes.VALIDATION_ERROR, message, details);
  }

  static forbidden(message: string, details?: Record<string, unknown>): ApiError {
    return new ApiError(403, ErrorCodes.FORBIDDEN, message, details);
  }

  static organizationRequired(message?: string): ApiError {
    return new ApiError(
      403,
      ErrorCodes.ORGANIZATION_REQUIRED,
      message ??
        "Se requiere organización activa. Envía X-Organization-Id o selecciona una organización."
    );
  }

  static notFound(message: string): ApiError {
    return new ApiError(404, ErrorCodes.NOT_FOUND, message);
  }

  /** 500 genérico: nunca incluye mensajes internos ni stack. */
  static internalSafe(): ApiError {
    return new ApiError(
      500,
      ErrorCodes.INTERNAL_ERROR,
      "Ocurrió un error inesperado. Intenta de nuevo más tarde."
    );
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

export function sendApiError(res: Response, err: ApiError): void {
  res.status(err.statusCode).json(err.toJSON());
}

/**
 * Mapea errores conocidos de Prisma a respuesta segura.
 * Otros códigos devuelven null (tratar como error interno genérico).
 */
export function mapPrismaKnownError(error: unknown): ApiError | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return null;
  }
  switch (error.code) {
    case "P2002":
      return new ApiError(
        409,
        ErrorCodes.CONFLICT,
        "Ya existe un recurso con esos datos.",
        {
          target: error.meta?.target ?? null,
        }
      );
    case "P2025":
      return new ApiError(
        404,
        ErrorCodes.NOT_FOUND,
        "Recurso no encontrado."
      );
    case "P2003":
      return new ApiError(
        400,
        ErrorCodes.VALIDATION_ERROR,
        "Referencia inválida o recurso relacionado inexistente."
      );
    default:
      return null;
  }
}

/**
 * Convierte cualquier error en `ApiError` seguro para el cliente.
 * Los detalles internos solo se registran con `logAppError` en el controlador/middleware.
 */
export function toSafeApiError(error: unknown): ApiError {
  if (isApiError(error)) {
    return error;
  }
  const prismaErr = mapPrismaKnownError(error);
  if (prismaErr) {
    return prismaErr;
  }
  return ApiError.internalSafe();
}
