"use client";

import { useEffect, useState, useCallback } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { useAppRouter } from "@/hooks/useAppRouter";
import { ArrowLeft, CreditCard, Loader2 } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { CardContainer } from "@/components/ui/CardContainer";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";

type OrganizationRow = {
  id: string;
  name: string;
  planType: string;
  currentPeriodEnd: string | null;
  subscriptionStatus: string | null;
  role: string;
};

/** Etiqueta comercial con referencia de precio (mensual / anual públicos). */
function planLabel(planType: string): string {
  const p = planType.toUpperCase();
  if (p === "BASIC") return "Arranque — $799/mes · $7,990/año";
  if (p === "PRO") return "Crecimiento — $1,799/mes · $17,990/año";
  if (p === "ENTERPRISE") return "Empresa — $3,500/mes · $35,000/año (+14 días gratis 1.er ciclo)";
  return planType;
}

/** Nombre corto para badge del plan actual. */
function planBadgeLabel(planType: string): string {
  const p = planType.toUpperCase();
  if (p === "BASIC") return "Arranque";
  if (p === "PRO") return "Crecimiento";
  if (p === "ENTERPRISE") return "Empresa";
  return planType;
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function planTypeToTier(
  planType: string | null | undefined
): "basic" | "pro" | "enterprise" | null {
  const p = (planType ?? "").toUpperCase();
  if (p === "BASIC") return "basic";
  if (p === "PRO") return "pro";
  if (p === "ENTERPRISE") return "enterprise";
  return null;
}

export default function ConfigBillingPage() {
  const router = useAppRouter();
  const { organizationId, loading: orgLoading } = useUserRole();
  const {
    permissions: p,
    loading: permLoading,
    isOwner,
  } = usePermissions();
  const [org, setOrg] = useState<OrganizationRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState<
    "basic" | "pro" | "enterprise" | null
  >(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [billingCycle, setBillingCycle] = useState<"month" | "year">("month");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.get<{ organizations: OrganizationRow[] }>(
        "/organizations/me"
      );
      const orgs = data.organizations ?? [];
      const current =
        (organizationId
          ? orgs.find((o) => o.id === organizationId)
          : null) ?? orgs[0] ?? null;
      setOrg(current);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo cargar la organización"
      );
      setOrg(null);
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    if (orgLoading) return;
    void load();
  }, [orgLoading, load]);

  useEffect(() => {
    if (permLoading) return;
    if (!isOwner) {
      router.replace("/config");
    }
  }, [permLoading, isOwner, router]);

  const canManage = p.organization.canEdit;

  const subStatusLower = (org?.subscriptionStatus ?? "").toLowerCase();
  const hasActiveStripeSubscription =
    subStatusLower === "active" || subStatusLower === "trialing";
  const currentTier = planTypeToTier(org?.planType);

  const startCheckout = async (tier: "basic" | "pro" | "enterprise") => {
    if (!organizationId) {
      setError("Selecciona una organización.");
      return;
    }
    if (hasActiveStripeSubscription) {
      return;
    }
    setCheckoutLoading(tier);
    setError(null);
    try {
      const res = await apiClient.post<{ url: string }>(
        "/billing/create-checkout-session",
        { tier, billingInterval: billingCycle },
        getApiOptions(organizationId)
      );
      if (!res.url) {
        throw new Error("El servidor no devolvió URL de pago");
      }
      try {
        localStorage.setItem("checkout_org_id", organizationId);
      } catch {
        /* storage no disponible */
      }
      window.location.href = res.url;
    } catch (err: unknown) {
      const apiErr = err as Error & {
        status?: number;
        body?: { code?: string; error?: string; message?: string };
      };
      const code = apiErr.body?.code;
      if (code === "ALREADY_SUBSCRIBED" || apiErr.status === 409) {
        setError(
          "Ya tienes una suscripción activa. Puedes gestionarla desde tu cuenta."
        );
        setCheckoutLoading(null);
        return;
      }
      setError("Error al iniciar el pago. Intenta nuevamente.");
      setCheckoutLoading(null);
    }
  };

  const updatePlan = async (tier: "basic" | "pro" | "enterprise") => {
    if (!organizationId) {
      setError("Selecciona una organización.");
      return;
    }
    if (currentTier === tier) {
      return;
    }
    setCheckoutLoading(tier);
    setError(null);
    try {
      await apiClient.post(
        "/billing/update-subscription",
        { tier },
        getApiOptions(organizationId)
      );
      window.location.reload();
    } catch {
      setError("No se pudo actualizar el plan");
      setCheckoutLoading(null);
    }
  };

  const onPlanAction = (tier: "basic" | "pro" | "enterprise") => {
    if (hasActiveStripeSubscription) {
      return void updatePlan(tier);
    }
    return void startCheckout(tier);
  };

  const openPortal = async () => {
    if (!organizationId || !hasActiveStripeSubscription) {
      return;
    }
    setPortalLoading(true);
    setError(null);
    try {
      const res = await apiClient.post<{ url: string }>(
        "/billing/create-portal-session",
        {},
        getApiOptions(organizationId)
      );
      if (!res.url) {
        throw new Error("Sin URL de portal");
      }
      window.location.href = res.url;
    } catch {
      setError("No se pudo abrir el portal de facturación");
      setPortalLoading(false);
    }
  };

  const subscriptionStateLabel = (() => {
    const s = org?.subscriptionStatus;
    if (!s) return "—";
    const u = s.toLowerCase();
    if (u === "trialing") return "En prueba (Stripe)";
    if (u === "active") return "Activa";
    if (u === "past_due") return "Pago vencido";
    if (u === "canceled" || u === "cancelled") return "Cancelada";
    return s;
  })();

  const expirationLabel = (() => {
    if (!org?.currentPeriodEnd) return "—";
    return formatDate(org.currentPeriodEnd);
  })();

  const expirationHint = org?.currentPeriodEnd
    ? "Fin del período actual (Stripe)"
    : "";

  if (orgLoading || permLoading || loading) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm flex items-center gap-3 text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin" />
          Cargando facturación…
        </div>
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm flex items-center gap-3 text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin" />
          Redirigiendo…
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <AppLink
          href="/config"
          className="inline-flex items-center gap-1 text-sm text-tuvia-primary hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Configuración
        </AppLink>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-start gap-3">
          <CreditCard className="w-8 h-8 text-tuvia-primary shrink-0" />
          <div>
            <h1 className="text-lg font-semibold text-tuvia-dark">
              Plan y facturación
            </h1>
            <p className="text-slate-500 text-sm mt-1">
              Consulta el plan de tu organización y suscríbete a Arranque,
              Crecimiento o Empresa mediante Stripe Checkout. Elige facturación
              mensual o anual antes de pagar; los códigos fundadores se aplican
              en la pantalla de Stripe (solo Crecimiento/Empresa según tu
              cupón).
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <CardContainer>
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <h2 className="text-base font-semibold text-tuvia-dark">
            {org?.name ?? "Organización"}
          </h2>
          {org && (
            <span
              className="inline-flex items-center rounded-full bg-tuvia-primary/10 text-tuvia-primary px-2.5 py-0.5 text-xs font-semibold"
              title="Plan actual"
            >
              {planBadgeLabel(org.planType)}
            </span>
          )}
        </div>
        <dl className="space-y-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2 border-b border-slate-100 pb-3">
            <dt className="text-slate-500">Plan (tipo)</dt>
            <dd className="font-medium text-tuvia-dark text-right max-w-[min(100%,18rem)]">
              {org ? (
                <span>
                  {planLabel(org.planType)}
                  <span className="text-slate-500 font-normal"> · {org.planType}</span>
                </span>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 border-b border-slate-100 pb-3">
            <dt className="text-slate-500">Estado de suscripción</dt>
            <dd className="font-medium text-tuvia-dark text-right">
              {subscriptionStateLabel}
            </dd>
          </div>
          <div className="flex flex-wrap justify-between gap-2 border-b border-slate-100 pb-3">
            <dt className="text-slate-500">Próxima facturación / fin de período</dt>
            <dd className="text-right">
              <span className="font-medium text-tuvia-dark block">
                {expirationLabel}
              </span>
              {expirationHint && (
                <span className="text-xs text-slate-500">{expirationHint}</span>
              )}
            </dd>
          </div>
        </dl>
      </CardContainer>

      {canManage ? (
        <CardContainer>
          <h3 className="text-base font-semibold text-tuvia-dark mb-3">
            Actualizar plan
          </h3>
          <p className="text-sm text-slate-500 mb-4">
            {hasActiveStripeSubscription
              ? "Tu suscripción está activa o en período de prueba con Stripe. Puedes cambiar de plan con los botones (prorrateo en Stripe) o abrir el portal para método de pago, facturas o cancelación."
              : "Elige si pagas mes a mes o un año por adelantado (precio anual = equivalente a 10 meses). Serás redirigido a Stripe; allí puedes introducir un código promocional si te lo dimos."}
          </p>
          {!hasActiveStripeSubscription ? (
            <div
              className="mb-4 inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1"
              role="group"
              aria-label="Ciclo de facturación"
            >
              <button
                type="button"
                onClick={() => setBillingCycle("month")}
                className={[
                  "rounded-md px-3 py-2 text-xs sm:text-sm font-medium transition",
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
                  "rounded-md px-3 py-2 text-xs sm:text-sm font-medium transition",
                  billingCycle === "year"
                    ? "bg-white text-tuvia-dark shadow-sm"
                    : "text-slate-600 hover:text-tuvia-dark",
                ].join(" ")}
              >
                Anual (ahorro 2 meses)
              </button>
            </div>
          ) : null}
          {hasActiveStripeSubscription && (
            <p
              className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4"
              role="status"
            >
              Ya tienes una suscripción activa
            </p>
          )}
          {hasActiveStripeSubscription && (
            <div className="mb-4">
              <PrimaryButton
                type="button"
                disabled={portalLoading}
                onClick={() => void openPortal()}
                className="justify-center min-h-[2.75rem] w-full sm:w-auto"
              >
                {portalLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden />
                    Abriendo portal…
                  </>
                ) : (
                  "Gestionar suscripción"
                )}
              </PrimaryButton>
            </div>
          )}
          <div className="flex flex-col sm:flex-row flex-wrap gap-3">
            <PrimaryButton
              type="button"
              disabled={
                checkoutLoading !== null ||
                (hasActiveStripeSubscription && currentTier === "basic")
              }
              onClick={() => onPlanAction("basic")}
              className="justify-center min-h-[2.75rem] bg-slate-50 text-tuvia-dark border border-slate-200 hover:bg-slate-100 shadow-none"
            >
              {checkoutLoading === "basic" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden />
                  {hasActiveStripeSubscription
                    ? "Actualizando plan…"
                    : "Procesando pago…"}
                </>
              ) : hasActiveStripeSubscription && currentTier === "basic" ? (
                "Plan actual (Arranque)"
              ) : (
                "Plan Arranque"
              )}
            </PrimaryButton>
            <PrimaryButton
              type="button"
              disabled={
                checkoutLoading !== null ||
                (hasActiveStripeSubscription && currentTier === "pro")
              }
              onClick={() => onPlanAction("pro")}
              className="justify-center min-h-[2.75rem]"
            >
              {checkoutLoading === "pro" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden />
                  {hasActiveStripeSubscription
                    ? "Actualizando plan…"
                    : "Procesando pago…"}
                </>
              ) : hasActiveStripeSubscription && currentTier === "pro" ? (
                "Plan actual (Crecimiento)"
              ) : (
                "Actualizar a Crecimiento"
              )}
            </PrimaryButton>
            <PrimaryButton
              type="button"
              disabled={
                checkoutLoading !== null ||
                (hasActiveStripeSubscription && currentTier === "enterprise")
              }
              onClick={() => onPlanAction("enterprise")}
              className="justify-center min-h-[2.75rem] bg-white text-tuvia-primary border border-tuvia-primary hover:bg-slate-50 shadow-none"
            >
              {checkoutLoading === "enterprise" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden />
                  {hasActiveStripeSubscription
                    ? "Actualizando plan…"
                    : "Procesando pago…"}
                </>
              ) : hasActiveStripeSubscription && currentTier === "enterprise" ? (
                "Plan actual (Empresa)"
              ) : (
                "Actualizar a Empresa"
              )}
            </PrimaryButton>
          </div>
        </CardContainer>
      ) : (
        <CardContainer>
          <p className="text-sm text-slate-600">
            No tienes permiso para gestionar el plan de esta organización
            (se requiere permiso de edición en organización).
          </p>
        </CardContainer>
      )}
    </div>
  );
}
