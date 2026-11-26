import type { OrganizationPlanApiResponse } from "@/hooks/useUserPlan";

/** Flags enviados en GET /user/plan → limits (PlanDefinition). */
export type PlanLimitsFlags = {
  financialAccess?: boolean;
  globalDashboard?: boolean;
};

/**
 * Tablero financiero org. (GET /reports/financial-dashboard) exige `globalDashboard`.
 * Módulos que miran solo ledger suelen usar `financialAccess`. En BASIC ambos son false.
 *
 * @param isDemoRoute Si es true (ruta `/demo/*`), no bloquear — UI demo siempre desbloqueada.
 */
export function isOrganizationFinancialDashboardLocked(
  plan: OrganizationPlanApiResponse | null,
  planLoading: boolean,
  isDemoRoute = false
): boolean {
  if (isDemoRoute) return false;
  if (planLoading || !plan) return false;
  const lim = plan.limits as PlanLimitsFlags;
  return lim.globalDashboard !== true;
}

/**
 * APIs con `planGuardFinancialAccess`: resumen por obra, movimientos, historial de costos.
 * En Arranque (`financialAccess` false) no deben llamarse para evitar 403 y modales falsos.
 */
export function organizationHasFinancialLedgerApiAccess(
  plan: OrganizationPlanApiResponse | null,
  planLoading: boolean,
  isDemoRoute = false
): boolean {
  if (isDemoRoute) return true;
  if (planLoading || !plan) return false;
  const lim = plan.limits as PlanLimitsFlags;
  return lim.financialAccess === true;
}
