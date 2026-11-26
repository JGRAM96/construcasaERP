"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/apiClient";
import { PUBLIC_PLAN_PRICE_LINES, type PublicPlanPriceKey } from "@/lib/publicPlanPricing";
import { Check } from "lucide-react";

type MeOrg = {
  id: string;
  subscriptionStatus: string | null;
  onboardingCompleted?: boolean;
};

type PlanKey = PublicPlanPriceKey;

/** Mapeo a los tiers del backend (STRIPE_PRICE_* en servidor). */
const PLAN_KEY_TO_TIER: Record<PlanKey, "basic" | "pro" | "enterprise"> = {
  arranque: "basic",
  crecimiento: "pro",
  empresa: "enterprise",
};

const PLANS: Array<{
  key: PlanKey;
  name: string;
  priceLineMonthly: string;
  priceLineYearly: string;
  features: string[];
  highlight?: boolean;
}> = [
  {
    key: "arranque",
    name: "Arranque",
    ...PUBLIC_PLAN_PRICE_LINES.arranque,
    features: [
      "2 obras",
      "20 trabajadores",
      "2 usuarios",
      "Nómina",
      "Materiales",
      "Chat",
    ],
  },
  {
    key: "crecimiento",
    name: "Crecimiento",
    ...PUBLIC_PLAN_PRICE_LINES.crecimiento,
    features: [
      "3 obras",
      "70 trabajadores",
      "4 usuarios",
      "+ Contratos",
      "Dashboard financiero",
      "Alertas",
      "Chat + Video",
    ],
    highlight: true,
  },
  {
    key: "empresa",
    name: "Empresa",
    ...PUBLIC_PLAN_PRICE_LINES.empresa,
    features: [
      "10 obras",
      "200 trabajadores",
      "10 usuarios",
      "Todo incluido",
      "Soporte prioritario",
    ],
  },
];

function EmployerSubscriptionNotice() {
  return (
    <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <h1 className="text-xl font-bold text-tuvia-dark sm:text-2xl">
        Suscripción de la empresa
      </h1>
      <p className="mt-4 text-sm text-tuvia-dark/80 leading-relaxed">
        Tu cuenta está vinculada a una empresa que no tiene suscripción activa.
        Contacta al administrador de tu empresa.
      </p>
    </div>
  );
}

function ChoosePlanContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const employerReason = searchParams.get("reason") === "employer";

  const [orgId, setOrgId] = useState<string | null>(null);
  const [loadingMe, setLoadingMe] = useState(true);
  const [checkoutKey, setCheckoutKey] = useState<PlanKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [billingCycle, setBillingCycle] = useState<"month" | "year">("month");

  useEffect(() => {
    if (employerReason) {
      setLoadingMe(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const data = await apiClient.get<{ organizations: MeOrg[] }>(
          "/organizations/me"
        );
        const first = data.organizations?.[0];
        if (cancelled) return;
        if (!first?.id) {
          setError("No se encontró tu organización.");
          setLoadingMe(false);
          return;
        }
        if (first.onboardingCompleted === false) {
          router.replace("/onboarding/step-1");
          return;
        }
        setOrgId(first.id);
        const st = first.subscriptionStatus ?? "";
        if (st === "active" || st === "trialing") {
          router.replace("/dashboard");
          return;
        }
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : "No se pudo cargar tu cuenta"
          );
        }
      } finally {
        if (!cancelled) setLoadingMe(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router, employerReason]);

  if (employerReason) {
    return <EmployerSubscriptionNotice />;
  }

  async function handleSelect(plan: (typeof PLANS)[number]) {
    if (!orgId) return;
    setError(null);
    setCheckoutKey(plan.key);
    try {
      const checkoutBody: {
        tier: (typeof PLAN_KEY_TO_TIER)[PlanKey];
        organizationId: string;
        trialDays?: number;
        billingInterval?: "month" | "year";
      } = {
        tier: PLAN_KEY_TO_TIER[plan.key],
        organizationId: orgId,
        billingInterval: billingCycle,
      };
      if (plan.key === "empresa") {
        checkoutBody.trialDays = 14;
      }
      const res = await fetch("/api/billing/create-checkout-session", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(checkoutBody),
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        setError(
          data.message ||
            data.error ||
            `No se pudo iniciar el pago (${res.status})`
        );
        return;
      }
      try {
        localStorage.setItem("checkout_org_id", orgId);
      } catch {
        /* storage no disponible */
      }
      window.location.href = data.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de red");
    } finally {
      setCheckoutKey(null);
    }
  }

  if (loadingMe) {
    return (
      <div className="w-full max-w-6xl rounded-xl border border-slate-200 bg-white p-8 text-center text-tuvia-dark/60">
        Cargando planes…
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl">
      <div className="text-center mb-10">
        <h1 className="text-2xl font-bold text-tuvia-dark sm:text-3xl">
          Elige tu plan
        </h1>
        <p className="mt-2 text-sm text-tuvia-dark/70">
          Selecciona el plan que mejor se adapte a tu empresa.
        </p>
        <div
          className="mt-6 inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1"
          role="group"
          aria-label="Ciclo de facturación"
        >
          <button
            type="button"
            onClick={() => setBillingCycle("month")}
            className={[
              "rounded-md px-4 py-2 text-sm font-medium transition",
              billingCycle === "month"
                ? "bg-white text-tuvia-dark shadow-sm"
                : "text-slate-600 hover:text-tuvia-dark",
            ].join(" ")}
          >
            Mensual
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle("year")}
            className={[
              "rounded-md px-4 py-2 text-sm font-medium transition",
              billingCycle === "year"
                ? "bg-white text-tuvia-dark shadow-sm"
                : "text-slate-600 hover:text-tuvia-dark",
            ].join(" ")}
          >
            Anual (ahorro 2 meses)
          </button>
        </div>
        {billingCycle === "year" ? (
          <p className="mt-3 max-w-xl mx-auto text-xs text-tuvia-dark/60">
            Códigos de descuento fundadores (Crecimiento/Empresa): introdúcelos en la
            pantalla de pago de Stripe si te lo proporcionamos.
          </p>
        ) : null}
      </div>

      {error ? (
        <p
          className="mb-6 rounded-lg bg-red-50 px-4 py-3 text-center text-sm text-red-700"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <div className="grid gap-6 md:grid-cols-3">
        {PLANS.map((plan) => {
          const busy = checkoutKey === plan.key;
          return (
            <div
              key={plan.key}
              className={[
                "relative flex flex-col rounded-xl border bg-white p-6 shadow-sm transition",
                plan.highlight
                  ? "border-tuvia-primary ring-2 ring-tuvia-primary/30 md:scale-[1.02] md:z-[1]"
                  : "border-slate-200",
              ].join(" ")}
            >
              {plan.highlight ? (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-tuvia-primary px-3 py-0.5 text-xs font-semibold text-white">
                  Recomendado
                </span>
              ) : null}
              <h2 className="text-lg font-bold text-tuvia-dark">{plan.name}</h2>
              <p className="mt-2 text-sm font-medium text-tuvia-dark/90">
                {billingCycle === "year"
                  ? plan.priceLineYearly
                  : plan.priceLineMonthly}
              </p>
              <ul className="mt-5 flex-1 space-y-2.5 text-sm text-tuvia-dark/80">
                {plan.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-tuvia-secondary"
                      aria-hidden
                    />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={!orgId || busy}
                onClick={() => void handleSelect(plan)}
                className={[
                  "mt-8 w-full rounded-lg py-3 text-sm font-semibold transition",
                  plan.highlight
                    ? "bg-tuvia-primary text-white hover:bg-tuvia-primary/90 disabled:opacity-50"
                    : "border border-slate-300 bg-white text-tuvia-dark hover:bg-slate-50 disabled:opacity-50",
                ].join(" ")}
              >
                {busy ? "Procesando…" : "Seleccionar"}
              </button>
            </div>
          );
        })}
      </div>

      <p className="mt-10 text-center text-xs text-tuvia-dark/50">
        Puedes cambiar de plan en cualquier momento.
      </p>
    </div>
  );
}

export default function ChoosePlanPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-6xl rounded-xl border border-slate-200 bg-white p-8 text-center text-tuvia-dark/60">
          Cargando…
        </div>
      }
    >
      <ChoosePlanContent />
    </Suspense>
  );
}
