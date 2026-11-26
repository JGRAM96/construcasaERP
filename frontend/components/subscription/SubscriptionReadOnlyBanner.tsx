"use client";

import { AppLink } from "@/components/ui/AppLink";
import { AlertTriangle } from "lucide-react";
import { usePermissions } from "@/hooks/useUserRole";
import { useIsDemoRoute } from "@/hooks/useIsDemoRoute";

/**
 * Muestra cuando la suscripción no está activa/trialing y no hay trial interno vigente.
 * Alineado con el gate de suscripción: si aplica, el edge redirige a facturación; esto evita desajustes puntuales en UI.
 */
export function SubscriptionReadOnlyBanner() {
  const isDemoRoute = useIsDemoRoute();
  const {
    subscriptionAllowsWrites,
    loading,
    user,
    organizationId,
    isOwner,
  } = usePermissions();

  if (isDemoRoute) {
    return null;
  }

  if (!user || loading || !organizationId) {
    return null;
  }

  if (!isOwner) {
    return null;
  }

  if (subscriptionAllowsWrites) {
    return null;
  }

  return (
    <div
      className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-3 text-amber-950"
      role="status"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-3 text-center sm:text-left sm:justify-between">
        <div className="flex items-start gap-2 sm:items-center min-w-0">
          <AlertTriangle
            className="h-5 w-5 shrink-0 text-amber-700 mt-0.5 sm:mt-0"
            aria-hidden
          />
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-amber-950">
              Tu período de prueba ha terminado
            </p>
            <p className="text-amber-900/85 mt-0.5 text-xs sm:text-sm">
              Puedes seguir consultando la información. Para crear o editar datos, activa un
              plan o renueva tu suscripción.
            </p>
          </div>
        </div>
        <AppLink
          href="/config/billing"
          className="shrink-0 rounded-lg bg-amber-800 px-4 py-2 text-sm font-medium text-white hover:bg-amber-900 transition-colors"
        >
          Ver planes y facturación
        </AppLink>
      </div>
    </div>
  );
}
