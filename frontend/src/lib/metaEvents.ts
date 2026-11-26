/**
 * Meta Pixel — eventos personalizados (conversiones / señales). Sin bloquear UI.
 * Requiere fbq cargado (base pixel en layout / _document).
 */

export type MetaConversionPayload = {
  organizationId: string;
  usageScore: string;
  subscriptionStatus: string | null;
  trialDaysLeft: number | null;
};

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

const EVENT_PAYMENT_FAILED = "PaymentFailed";
const EVENT_HIGH_USAGE_NO_PAYMENT = "HighUsageNoPayment";
const EVENT_TRIAL_EXPIRING = "TrialExpiring";

/** Claves localStorage: meta_event_{tipo}_{orgId} */
const LS_PAYMENT_FAILED = "payment_failed";
const LS_HIGH_USAGE = "high_usage";
const LS_TRIAL_EXPIRING = "trial_expiring";

function hasFbq(): boolean {
  return typeof window !== "undefined" && typeof window.fbq === "function";
}

function storageKey(type: string, organizationId: string): string {
  return `meta_event_${type}_${organizationId}`;
}

function alreadyFired(type: string, organizationId: string): boolean {
  try {
    return Boolean(localStorage.getItem(storageKey(type, organizationId)));
  } catch {
    return false;
  }
}

function markFired(type: string, organizationId: string): void {
  try {
    localStorage.setItem(storageKey(type, organizationId), "1");
  } catch {
    /* modo privado / cuota */
  }
}

function trackCustomOnce(
  type: string,
  eventName: string,
  payload: MetaConversionPayload
): void {
  if (!hasFbq()) {
    return;
  }
  if (alreadyFired(type, payload.organizationId)) {
    return;
  }
  try {
    window.fbq!("trackCustom", eventName, {
      organizationId: payload.organizationId,
      usageScore: payload.usageScore,
      subscriptionStatus: payload.subscriptionStatus,
      trialDaysLeft: payload.trialDaysLeft,
    });
    markFired(type, payload.organizationId);
  } catch (e) {
    console.warn("[metaEvents]", e);
  }
}

export function trackPaymentFailed(payload: MetaConversionPayload): void {
  trackCustomOnce(LS_PAYMENT_FAILED, EVENT_PAYMENT_FAILED, payload);
}

export function trackHighUsageNoPayment(payload: MetaConversionPayload): void {
  trackCustomOnce(LS_HIGH_USAGE, EVENT_HIGH_USAGE_NO_PAYMENT, payload);
}

/**
 * @param daysLeft Días de prueba restantes (o null si no aplica)
 * @param payload org + métricas; el payload enviado a Meta incluye `trialDaysLeft: daysLeft`
 */
export function trackTrialExpiring(
  daysLeft: number | null,
  payload: Omit<MetaConversionPayload, "trialDaysLeft">
): void {
  trackCustomOnce(LS_TRIAL_EXPIRING, EVENT_TRIAL_EXPIRING, {
    ...payload,
    trialDaysLeft: daysLeft,
  });
}
