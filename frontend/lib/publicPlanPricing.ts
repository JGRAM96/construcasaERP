/**
 * Precios públicos mensual/anual — misma fuente para landing (`LandingPricing`) y onboarding (`choose-plan`).
 * Mantener alineado con montos en Stripe al cambiar tarifas.
 */

export type PublicPlanPriceKey = "arranque" | "crecimiento" | "empresa";

export const PUBLIC_PLAN_PRICE_LINES: Record<
  PublicPlanPriceKey,
  { priceLineMonthly: string; priceLineYearly: string }
> = {
  arranque: {
    priceLineMonthly: "$799 MXN/mes",
    priceLineYearly: "$7,990 MXN/año · equiv. a 10 meses (2 meses gratis)",
  },
  crecimiento: {
    priceLineMonthly: "$1,799 MXN/mes",
    priceLineYearly: "$17,990 MXN/año · equiv. a 10 meses (2 meses gratis)",
  },
  empresa: {
    priceLineMonthly: "$3,500 MXN/mes + 14 días gratis",
    priceLineYearly:
      "$35,000 MXN/año · equiv. a 10 meses + 14 días gratis en 1.º ciclo",
  },
};
