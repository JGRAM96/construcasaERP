/**
 * Códigos de error API estables y legibles por máquina.
 * No cambiar strings existentes sin versión de API / changelog para clientes.
 */
export const ErrorCodes = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  /** Identidad válida, pero sin membresía ni invitación. */
  USER_NOT_ALLOWED: "USER_NOT_ALLOWED",
  /** No se pudieron obtener las llaves de Cloudflare Access. */
  AUTH_UNAVAILABLE: "AUTH_UNAVAILABLE",
  /** Anti-CSRF: la petición no viene de la página del sistema. */
  ORIGIN_NOT_ALLOWED: "ORIGIN_NOT_ALLOWED",
  /** Varias membresías: el cliente debe enviar `X-Organization-Id`. */
  ORG_HEADER_REQUIRED: "ORG_HEADER_REQUIRED",
  ORGANIZATION_REQUIRED: "ORGANIZATION_REQUIRED",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
