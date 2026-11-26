"use client";

import { useEffect } from "react";
import {
  PLAN_FEATURE_LOCKED_EVENT,
  type PlanFeatureLockedEventDetail,
} from "@/lib/planUpgradeError";
import { useAppToast } from "@/components/ui/AppToastProvider";
import { useIsDemoRoute } from "@/hooks/useIsDemoRoute";

/**
 * Aviso breve cuando el backend devuelve `Plan insuficiente` (módulo no incluido en el plan).
 * No debe confundirse con cupos (`Plan limit reached`), que usa PlanUpgradeModalHost.
 */
export function PlanFeatureLockedToastHost() {
  const { showToast } = useAppToast();
  const isDemoRoute = useIsDemoRoute();

  useEffect(() => {
    if (isDemoRoute) return;

    const onEvent = (ev: Event) => {
      const ce = ev as CustomEvent<PlanFeatureLockedEventDetail>;
      const msg = ce.detail?.message?.trim();
      showToast({
        variant: "info",
        title: "No incluido en tu plan actual",
        description:
          msg ||
          "Esta función requiere un plan superior. Revisa facturación para ver opciones.",
      });
    };

    window.addEventListener(PLAN_FEATURE_LOCKED_EVENT, onEvent as EventListener);
    return () =>
      window.removeEventListener(
        PLAN_FEATURE_LOCKED_EVENT,
        onEvent as EventListener
      );
  }, [isDemoRoute, showToast]);

  return null;
}
