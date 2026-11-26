"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CreditCard } from "lucide-react";
import { useIsDemoRoute } from "@/hooks/useIsDemoRoute";

const MS_PER_DAY = 86_400_000;

type TrialTone = "green" | "amber" | "red" | "expired";

function getTone(
  isExpired: boolean,
  daysLeft: number | null
): TrialTone {
  if (isExpired) return "expired";
  if (daysLeft == null) return "green";
  if (daysLeft <= 1) return "red";
  if (daysLeft <= 3) return "red";
  if (daysLeft <= 7) return "amber";
  return "green";
}

const toneClass: Record<TrialTone, string> = {
  green: "bg-emerald-50/90 text-emerald-900 border-b border-emerald-100/80",
  amber: "bg-amber-50/90 text-amber-950 border-b border-amber-100/80",
  red: "bg-rose-50/90 text-rose-900 border-b border-rose-100/80",
  expired: "bg-rose-100/85 text-rose-950 border-b border-rose-200/80",
};

type TrialBannerProps = {
  /** Desde membreza activa (p. ej. GET /organizations/me vía usePermissions) */
  trialEndsAt: string | null;
  subscriptionStatus: string | null;
  /** true: CTA a facturación; false: mensaje para contactar al administrador */
  canSeeSubscriptionBillingUi: boolean;
};

function computeExpiration(trialEndsAt: string, nowMs: number) {
  const end = new Date(trialEndsAt).getTime();
  if (Number.isNaN(end)) {
    return { isExpired: true, daysLeft: null as number | null, diff: Number.NaN };
  }
  const diff = end - nowMs;
  let daysLeft: number | null = null;
  let isExpired = false;
  if (diff <= 0) {
    isExpired = true;
  } else {
    daysLeft = Math.ceil(diff / MS_PER_DAY);
  }
  return { isExpired, daysLeft, diff };
}

function buildMessage(
  isExpired: boolean,
  daysLeft: number | null
): string {
  if (isExpired) {
    return "Tu acceso a Tuvia ha expirado. Activa tu suscripción para continuar trabajando.";
  }
  if (daysLeft == null) {
    return "";
  }
  if (daysLeft === 1) {
    return "Tu acceso expira hoy. Evita interrupciones en tus obras.";
  }
  if (daysLeft <= 3) {
    return `Te quedan ${daysLeft} días. Evita perder acceso a tu información.`;
  }
  if (daysLeft <= 7) {
    return `Te quedan ${daysLeft} días de acceso completo.`;
  }
  return `Te quedan ${daysLeft} días de acceso a Tuvia.`;
}

/**
 * Aviso compacto de trial; solo datos ya cargados (sin fetch propio).
 */
export function TrialBanner({
  trialEndsAt,
  subscriptionStatus,
  canSeeSubscriptionBillingUi,
}: TrialBannerProps) {
  const router = useRouter();
  const isDemoRoute = useIsDemoRoute();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const tick = () => {
      setNow(Date.now());
    };
    const id = window.setInterval(tick, 60_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        tick();
      }
    };
    const onFocus = () => {
      tick();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const { shouldShow, message, tone } = useMemo(() => {
    if (trialEndsAt == null) {
      return { shouldShow: false, message: "", tone: "green" as TrialTone };
    }
    const st = (subscriptionStatus ?? "").trim();
    if (st === "active" || st === "trialing") {
      return { shouldShow: false, message: "", tone: "green" as TrialTone };
    }
    const { isExpired, daysLeft } = computeExpiration(trialEndsAt, now);
    const toneT = getTone(isExpired, daysLeft);
    return {
      shouldShow: true,
      message: buildMessage(isExpired, daysLeft),
      tone: toneT,
    };
  }, [trialEndsAt, subscriptionStatus, now]);

  if (isDemoRoute || !shouldShow) {
    return null;
  }

  return (
    <div
      className={`w-full flex items-center justify-center gap-2 sm:justify-between sm:px-4 px-2 py-1.5 min-h-[32px] max-h-10 text-xs sm:text-sm ${toneClass[tone]}`}
      role="status"
    >
      <p className="text-center sm:text-left leading-tight min-w-0 font-medium">
        {message}
      </p>
      {canSeeSubscriptionBillingUi ? (
        <button
          type="button"
          onClick={() => router.push("/config/billing")}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-current/20 bg-white/50 px-2.5 py-0.5 text-xs font-medium shadow-sm transition hover:bg-white/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-amber-500/50"
        >
          <CreditCard className="h-3.5 w-3.5 opacity-80" aria-hidden />
          Facturación
        </button>
      ) : (
        <span className="shrink-0 text-center sm:text-right text-xs sm:text-sm font-medium leading-tight max-w-[min(100%,18rem)]">
          El acceso a Tuvia está por expirar. Contacta a tu administrador para
          evitar perder información.
        </span>
      )}
    </div>
  );
}
