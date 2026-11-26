import { INTERNAL_MODE } from "@/lib/internalMode";

/**
 * Alineado con backend `ensureActiveSubscription` / `subscriptionAllowsWrites`.
 */

export const STRIPE_FULL_ACCESS = ["active", "trialing"] as const;

export type OrgSubscriptionFields = {
  subscriptionStatus?: string | null;
  trialEndsAt?: string | null;
};

export function subscriptionAllowsWrites(
  org: OrgSubscriptionFields | null | undefined
): boolean {
  if (INTERNAL_MODE) return true;
  if (!org) return false;
  const raw = org.subscriptionStatus;
  const st = raw != null ? String(raw).trim() : "";
  const status = st === "" ? null : st;
  if (status && (STRIPE_FULL_ACCESS as readonly string[]).includes(status)) {
    return true;
  }
  if (org.trialEndsAt) {
    const t = new Date(org.trialEndsAt);
    if (!Number.isNaN(t.getTime()) && t.getTime() > Date.now()) {
      return true;
    }
  }
  return false;
}
