/** Formato MXN solo para la demo (sin i18n externo). */
export function formatMx(value: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(value);
}
