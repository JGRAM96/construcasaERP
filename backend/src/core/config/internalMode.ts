/**
 * Construcasa ERP (copia interna de Tuvia).
 *
 * INTERNAL_MODE (por defecto: activo): sin planes, sin Stripe, sin límites comerciales.
 * MODULE_PAYROLL (por defecto: apagado): nómina oculta. Para reactivarla: MODULE_PAYROLL=true.
 */
export const INTERNAL_MODE = process.env.INTERNAL_MODE?.trim().toLowerCase() !== "false";

export const PAYROLL_ENABLED = process.env.MODULE_PAYROLL?.trim().toLowerCase() === "true";
