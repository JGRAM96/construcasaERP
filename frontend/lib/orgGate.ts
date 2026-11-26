/**
 * Cookie cache para gates de onboarding / suscripción en middleware (TTL corto).
 */

export const ORG_GATE_COOKIE_NAME = "tuvia_org_gate";

/** TTL recomendado en segundos (coincide con maxAge de la cookie). */
export const ORG_GATE_TTL_SEC = 300;

export type OrgGateCookiePayload = {
  /** epoch ms cuando expira el cache */
  exp: number;
  onboardingCompleted: boolean;
  subscriptionStatus: string | null;
  organizationId: string;
  /** true: suscripción no activa pero se permite entrar al app (solo lectura en API). */
  subscriptionReadOnly?: boolean;
  /** true si al fijar la cookie el trial de 14 días (trialEndsAt) aún no había vencido. */
  trialNotExpired?: boolean;
};

export function parseOrgGateCookie(raw: string | undefined | null): OrgGateCookiePayload | null {
  if (!raw || !raw.trim()) return null;
  try {
    const decoded = decodeURIComponent(raw.trim());
    const p = JSON.parse(decoded) as OrgGateCookiePayload;
    if (typeof p.exp !== "number" || typeof p.onboardingCompleted !== "boolean") return null;
    if (typeof p.organizationId !== "string" || !p.organizationId) return null;
    if (Date.now() > p.exp) return null;
    return {
      exp: p.exp,
      onboardingCompleted: p.onboardingCompleted,
      subscriptionStatus:
        p.subscriptionStatus === null || typeof p.subscriptionStatus === "string"
          ? p.subscriptionStatus
          : null,
      organizationId: p.organizationId,
      subscriptionReadOnly: p.subscriptionReadOnly === true,
      trialNotExpired: p.trialNotExpired === true,
    };
  } catch {
    return null;
  }
}

export function serializeOrgGateCookie(payload: OrgGateCookiePayload): string {
  return encodeURIComponent(JSON.stringify(payload));
}
