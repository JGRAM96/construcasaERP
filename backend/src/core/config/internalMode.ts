/**
 * Construcasa ERP (copia interna de Tuvia).
 *
 * INTERNAL_MODE (por defecto: activo): sin planes, sin Stripe, sin límites comerciales.
 * MODULE_PAYROLL (por defecto: apagado): nómina oculta. Para reactivarla: MODULE_PAYROLL=true.
 */
export const INTERNAL_MODE = process.env.INTERNAL_MODE?.trim().toLowerCase() !== "false";

/**
 * Permisos por puesto (tabla role_permissions). Encendidos salvo RBAC_ENFORCE=false.
 * Se lee en cada llamada para que las pruebas puedan cambiarlo.
 */
export function isRbacEnforced(): boolean {
  return process.env.RBAC_ENFORCE?.trim().toLowerCase() !== "false";
}

export const PAYROLL_ENABLED = process.env.MODULE_PAYROLL?.trim().toLowerCase() === "true";
