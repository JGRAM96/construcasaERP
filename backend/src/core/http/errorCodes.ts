/**
 * Códigos de error API estables y legibles por máquina.
 * No cambiar strings existentes sin versión de API / changelog para clientes.
 */
export const ErrorCodes = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  /** Varias membresías: el cliente debe enviar `X-Organization-Id`. */
  ORG_HEADER_REQUIRED: "ORG_HEADER_REQUIRED",
  ORGANIZATION_REQUIRED: "ORGANIZATION_REQUIRED",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
