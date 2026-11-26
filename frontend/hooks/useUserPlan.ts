"use client";

/**
 * Plan comercial de la **organización activa** (GET /user/plan).
 * @deprecated El nombre del hook es legado; usa `useOrganizationPlan` cuando puedas.
 *
 * No usa UserPlan ni plan por usuario — solo contexto de org (X-Organization-Id).
 */

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { apiClient } from "@/lib/apiClient";
import { log, error as logError } from "@/lib/logger";
import { getApiOptions } from "@/lib/apiOptions";

export type OrganizationPlanApiResponse = {
  planType: string;
  billingPlanType: string;
  plan: string;
  limits: Record<string, unknown>;
  usage: { projects: number; workers: number; users: number };
  /** Stripe (GET /user/plan): estado y período sincronizados por webhooks. */
  billing: {
    subscriptionStatus: string | null;
    currentPeriodEnd: string | null;
  };
  contractsUsed: null;
  contractsLimit: null;
};

/** Plan sintético para `/demo/*`: sin límites visibles en UI (tablero financiero, etc.). */
export const DEMO_FULL_UNLOCK_PLAN: OrganizationPlanApiResponse = {
  planType: "ENTERPRISE",
  billingPlanType: "ENTERPRISE",
  plan: "ENTERPRISE",
  limits: {
    globalDashboard: true,
    financialAccess: true,
  },
  usage: { projects: 99, workers: 99, users: 99 },
  billing: { subscriptionStatus: "active", currentPeriodEnd: null },
  contractsUsed: null,
  contractsLimit: null,
};

export function useOrganizationPlan(organizationId: string | null | undefined) {
  const pathname = usePathname();
  const isDemoRoute = pathname.startsWith("/demo");

  const [plan, setPlan] = useState<OrganizationPlanApiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isDemoRoute) {
      setPlan(DEMO_FULL_UNLOCK_PLAN);
      setLoading(false);
      return;
    }

    if (!organizationId) {
      setPlan(null);
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function fetchPlan() {
      try {
        const data = await apiClient.get<OrganizationPlanApiResponse>(
          "/user/plan",
          getApiOptions(organizationId)
        );
        if (!cancelled) {
          log("ORG PLAN FROM API", data);
          setPlan(data);
        }
      } catch (e) {
        logError("Organization plan fetch error", e);
        if (!cancelled) setPlan(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    setLoading(true);
    void fetchPlan();

    return () => {
      cancelled = true;
    };
  }, [organizationId, isDemoRoute]);

  return {
    plan: isDemoRoute ? DEMO_FULL_UNLOCK_PLAN : plan,
    loading: isDemoRoute ? false : loading,
  };
}

/** @deprecated Usar `useOrganizationPlan(organizationId)` con el id de org activa. */
export function useUserPlan() {
  const [plan, setPlan] = useState<OrganizationPlanApiResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(false);
    log("useUserPlan() sin organizationId está deprecado; no se llama a /user/plan.");
  }, []);

  return { plan, loading };
}
