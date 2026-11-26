/** Must match backend `EMPTY_PAYROLL_WARNING` (409 on normal generate). */
export const EMPTY_PAYROLL_WARNING = "EMPTY_PAYROLL_WARNING";

/**
 * Confirmación para POST `/projects/:id/payroll/replace`.
 * Lenguaje orientado a “actualizar lista desde la obra”, sin alarmar con “borrar”.
 */
export const PAYROLL_UPDATE_FROM_PROJECT_CONFIRM =
  "¿Actualizar esta nómina con el personal que tienes asignado a la obra ahora?\n\n" +
  "Se volverá a armar la lista de esta semana para incluir trabajadores nuevos o que acabas de asignar a la obra. " +
  "Si ya habías capturado montos en borrador (bonos, deducciones, días), revísalos después de actualizar.";

/** Leyenda junto al botón “Actualizar” (nómina ↔ plantilla de personal en obra). */
export const PAYROLL_UPDATE_FROM_PROJECT_LEGEND =
  "Úsalo cuando diste de alta o asignaste personas a la obra después de generar la nómina";
