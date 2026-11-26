/**
 * Errores 403 del backend por límites o funciones del plan (planGuard).
 * — `Plan limit reached`: cupos (obras, trabajadores, usuarios) → modal de upgrade.
 * — `Plan insuficiente`: módulo no incluido → aviso breve (toast), sin confundir con cupos.
 */

export const PLAN_UPGRADE_NEEDED_EVENT = "tuvia:plan-upgrade-needed";

export const PLAN_FEATURE_LOCKED_EVENT = "tuvia:plan-feature-locked";

export type PlanFeatureLockedEventDetail = {
  message?: string;
};

export type PlanUpgradeApiError = Error & {
  status?: number;
  body?: unknown;
};

function plan403Body(err: unknown): { error?: string; message?: string } | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as PlanUpgradeApiError;
  if (e.status !== 403) return undefined;
  return e.body as { error?: string; message?: string } | undefined;
}

export function isPlanLimitReachedApiError(err: unknown): err is PlanUpgradeApiError {
  const body = plan403Body(err);
  return body?.error === "Plan limit reached";
}

export function isPlanFeatureLockedApiError(err: unknown): err is PlanUpgradeApiError {
  const body = plan403Body(err);
  return body?.error === "Plan insuficiente";
}

/** Verdadero si el 403 es por plan (límite o función bloqueada). */
export function isPlanUpgradeApiError(err: unknown): err is PlanUpgradeApiError {
  return isPlanLimitReachedApiError(err) || isPlanFeatureLockedApiError(err);
}
