import type { UsageScoreLevel } from "../../core/automation/usageScore";

/**
 * Ponderaciones ajustables (admin priority).
 * Subir bajar aquí el peso de cada señal.
 */
export const PRIORITY_WEIGHTS = {
  HIGH_USAGE_NO_ACTIVE_SUB: 40,
  PAST_DUE: 50,
  TRIAL_UNDER_3_DAYS: 30,
  NO_ACTIVITY: -20,
} as const;

export type PriorityEngineInput = {
  usageScore: UsageScoreLevel;
  subscriptionStatus: string | null;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  hasActivity: boolean;
};

function isPaidLike(subscriptionStatus: string | null | undefined): boolean {
  const s = (subscriptionStatus ?? "").trim().toLowerCase();
  return s === "active" || s === "trialing";
}

/** Días hasta trialEndsAt; null si venció o no hay fecha. */
function trialDaysLeft(trialEndsAt: Date | null, now: Date): number | null {
  if (!trialEndsAt) {
    return null;
  }
  const ms = trialEndsAt.getTime() - now.getTime();
  if (ms <= 0) {
    return null;
  }
  return Math.max(1, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

/**
 * Puntuación compuesta para priorizar seguimiento comercial/CS.
 */
export function getOrganizationPriorityScore(
  input: PriorityEngineInput,
  now: Date = new Date()
): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  const sub = (input.subscriptionStatus ?? "").trim().toLowerCase();

  if (sub === "past_due") {
    score += PRIORITY_WEIGHTS.PAST_DUE;
    reasons.push("Suscripción en impago (past_due)");
  }

  if (input.usageScore === "HIGH" && !isPaidLike(input.subscriptionStatus)) {
    score += PRIORITY_WEIGHTS.HIGH_USAGE_NO_ACTIVE_SUB;
    reasons.push("Uso alto sin sub activa/trialing");
  }

  const daysLeft = trialDaysLeft(input.trialEndsAt, now);
  if (daysLeft !== null && daysLeft < 3) {
    score += PRIORITY_WEIGHTS.TRIAL_UNDER_3_DAYS;
    reasons.push(`Trial por vencer (${daysLeft}d)`);
  }

  if (!input.hasActivity) {
    score += PRIORITY_WEIGHTS.NO_ACTIVITY;
    reasons.push("Sin actividad (proyectos/nóminas)");
  }

  return { score, reasons };
}

const ACTIONS = {
  VENTA: "Contactar para venta",
  CERRAR_TRIAL: "Cerrar trial",
  RECUPERAR: "Recuperar pago",
  ACTIVAR: "Activar uso",
} as const;

/**
 * Siguiente paso sugerido (reglas en orden; ajustar aquí el playbook).
 */
export function getRecommendedAction(
  input: PriorityEngineInput,
  now: Date = new Date()
): string {
  const sub = (input.subscriptionStatus ?? "").trim().toLowerCase();

  if (sub === "past_due") {
    return ACTIONS.RECUPERAR;
  }

  const daysLeft = trialDaysLeft(input.trialEndsAt, now);
  if (daysLeft !== null && daysLeft < 3) {
    return ACTIONS.CERRAR_TRIAL;
  }

  if (input.usageScore === "HIGH" && !isPaidLike(input.subscriptionStatus)) {
    return ACTIONS.VENTA;
  }

  if (!input.hasActivity) {
    return ACTIONS.ACTIVAR;
  }

  return ACTIONS.VENTA;
}
