"use client";

import { useEffect, useState } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { apiClient } from "@/lib/apiClient";
import { usePermissions } from "@/hooks/useUserRole";
import { useIsDemoRoute } from "@/hooks/useIsDemoRoute";
import {
  trackHighUsageNoPayment,
  trackPaymentFailed,
  trackTrialExpiring,
} from "@/src/lib/metaEvents";

type PlanResponse = {
  softPaywallBanner?: boolean;
  automation?: {
    usageScore?: string;
    banner?: "upgrade" | "urgency" | "recovery" | "engagement" | null;
    trialDaysLeft?: number | null;
  };
  billing?: { subscriptionStatus?: string | null };
};

const baseLink =
  "font-semibold underline underline-offset-2 hover:opacity-90";

/**
 * Banners de monetización según backend (prioridad en API). No bloquea navegación.
 */
export function AutomationBanners() {
  const isDemoRoute = useIsDemoRoute();
  const { organizationId } = usePermissions();
  const [state, setState] = useState<PlanResponse | null>(null);

  useEffect(() => {
    if (isDemoRoute) {
      setState(null);
      return;
    }
    if (!organizationId) {
      setState(null);
      return;
    }
    let cancel = false;
    void (async () => {
      try {
        const data = await apiClient.get<PlanResponse>("/user/plan", {
          organizationId,
        });
        if (!cancel) setState(data);
      } catch {
        if (!cancel) setState(null);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [organizationId, isDemoRoute]);

  useEffect(() => {
    if (isDemoRoute) return;
    if (!organizationId || !state?.automation?.banner) {
      return;
    }
    const banner = state.automation.banner;
    if (
      banner !== "recovery" &&
      banner !== "upgrade" &&
      banner !== "urgency"
    ) {
      return;
    }
    const usageScore = String(state.automation?.usageScore ?? "");
    const subscriptionStatus = state.billing?.subscriptionStatus ?? null;
    const trialDaysLeft = state.automation.trialDaysLeft ?? null;
    const base = {
      organizationId,
      usageScore,
      subscriptionStatus,
      trialDaysLeft,
    };
    const core = {
      organizationId,
      usageScore,
      subscriptionStatus,
    };
    queueMicrotask(() => {
      if (banner === "recovery") {
        trackPaymentFailed(base);
      } else if (banner === "upgrade") {
        trackHighUsageNoPayment(base);
      } else {
        trackTrialExpiring(trialDaysLeft, core);
      }
    });
  }, [organizationId, state, isDemoRoute]);

  if (isDemoRoute) {
    return null;
  }

  if (!state) {
    return null;
  }

  const b = state.automation?.banner;
  const trialDays = state.automation?.trialDaysLeft;

  if (b === "recovery") {
    return (
      <div
        className="w-full px-3 py-2 text-center text-sm border-b border-red-300/90 bg-red-50 text-red-950"
        role="alert"
      >
        Tu pago falló. Evita interrupciones.{" "}
        <AppLink
          href="/config/billing"
          className={`${baseLink} text-red-900`}
        >
          Actualizar pago
        </AppLink>
      </div>
    );
  }

  if (b === "urgency") {
    const line =
      trialDays != null
        ? `Tu prueba termina en ${trialDays} ${
            trialDays === 1 ? "día" : "días"
          }.`
        : "Tu prueba termina pronto.";
    return (
      <div
        className="w-full px-3 py-2 text-center text-sm border-b border-amber-300/90 bg-amber-50 text-amber-950"
        role="status"
      >
        {line}{" "}
        <AppLink
          href="/config/billing"
          className={`${baseLink} text-amber-900`}
        >
          Elegir plan
        </AppLink>
      </div>
    );
  }

  if (b === "upgrade") {
    return (
      <div
        className="w-full px-3 py-2 text-center text-sm border-b border-amber-200/80 bg-amber-50/95 text-amber-950"
        role="status"
      >
        Ya estás usando Tuvia en producción.{" "}
        <AppLink
          href="/config/billing"
          className={`${baseLink} text-amber-900`}
        >
          Activa tu plan
        </AppLink>
      </div>
    );
  }

  if (b === "engagement") {
    return (
      <div
        className="w-full px-3 py-2 text-center text-sm border-b border-slate-200 bg-slate-50 text-slate-800"
        role="status"
      >
        Sigue sacando partido a tu plan: crea obras o nóminas para centralizar tu obra.{" "}
        <AppLink href="/projects" className={`${baseLink} text-slate-900`}>
          Ir a obras
        </AppLink>
      </div>
    );
  }

  if (state.softPaywallBanner) {
    return (
      <div
        className="w-full px-3 py-2 text-center text-sm border-b border-amber-200/80 bg-amber-50/95 text-amber-950"
        role="status"
      >
        Tu empresa ya está usando el sistema.{" "}
        <AppLink
          href="/config/billing"
          className={`${baseLink} text-amber-900`}
        >
          Activa tu plan
        </AppLink>{" "}
        para continuar.
      </div>
    );
  }

  return null;
}
