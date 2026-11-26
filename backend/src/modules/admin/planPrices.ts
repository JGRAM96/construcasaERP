import { OrganizationPlanType } from "@prisma/client";

/**
 * Precios mensuales de referencia (MXN) para MRR aproximado desde `planType` en BD.
 * No llama a Stripe; alinear con precios reales de producto/env si hace falta.
 */
export const PLAN_PRICES = {
  BASIC: 0,
  PRO: 499,
  ENTERPRISE: 1299,
} as const;

export const PLAN_PRICES_MXN: Record<OrganizationPlanType, number> = {
  [OrganizationPlanType.BASIC]: PLAN_PRICES.BASIC,
  [OrganizationPlanType.PRO]: PLAN_PRICES.PRO,
  [OrganizationPlanType.ENTERPRISE]: PLAN_PRICES.ENTERPRISE,
};

export function mrrForPlan(planType: OrganizationPlanType): number {
  return PLAN_PRICES_MXN[planType] ?? 0;
}
