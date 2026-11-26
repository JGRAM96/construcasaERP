"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, X } from "lucide-react";
import {
  PLAN_UPGRADE_NEEDED_EVENT,
  PLAN_FEATURE_LOCKED_EVENT,
  isPlanLimitReachedApiError,
  isPlanFeatureLockedApiError,
  type PlanFeatureLockedEventDetail,
} from "@/lib/planUpgradeError";
import { usePermissions } from "@/hooks/useUserRole";
import { useIsDemoRoute } from "@/hooks/useIsDemoRoute";
import { PrimaryButton } from "@/components/ui/PrimaryButton";

/**
 * Escucha errores de plan desde apiClient y muestra modal de upgrade.
 * También se puede abrir pasando un error a `notifyPlanUpgradeIfNeeded(err)` desde catch locales.
 */
export function PlanUpgradeModalHost() {
  const router = useRouter();
  const isDemoRoute = useIsDemoRoute();
  const { isOwner, loading } = usePermissions();
  const [open, setOpen] = useState(false);

  const goToBilling = useCallback(() => {
    setOpen(false);
    router.push("/config/billing");
  }, [router]);

  useEffect(() => {
    const onEvent = () => {
      if (!isOwner) return;
      setOpen(true);
    };
    window.addEventListener(PLAN_UPGRADE_NEEDED_EVENT, onEvent);
    return () => window.removeEventListener(PLAN_UPGRADE_NEEDED_EVENT, onEvent);
  }, [isOwner]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (isDemoRoute) {
    return null;
  }

  if (loading || !isOwner) {
    return null;
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-upgrade-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        aria-label="Cerrar"
        onClick={() => setOpen(false)}
      />
      <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="absolute right-3 top-3 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Cerrar"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-tuvia-primary/10 text-tuvia-primary">
          <Sparkles className="h-6 w-6" />
        </div>
        <h2
          id="plan-upgrade-title"
          className="mt-4 text-lg font-semibold text-tuvia-dark pr-8"
        >
          Has alcanzado el límite de tu plan
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Sube de plan para seguir creando obras, invitando a tu equipo o usando funciones
          avanzadas. Elige el nivel que mejor se adapte a tu obra.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Entendido
          </button>
          <PrimaryButton type="button" onClick={goToBilling} className="justify-center">
            Actualizar a Crecimiento
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}

/** Para usar en un catch() si el error no pasó por apiClient (p. ej. fetch manual). */
export function notifyPlanUpgradeIfNeeded(err: unknown): void {
  if (
    typeof window !== "undefined" &&
    window.location.pathname.startsWith("/demo")
  ) {
    return;
  }
  if (typeof window === "undefined") return;
  if (isPlanLimitReachedApiError(err)) {
    window.dispatchEvent(new CustomEvent(PLAN_UPGRADE_NEEDED_EVENT));
    return;
  }
  if (isPlanFeatureLockedApiError(err)) {
    const b = (err as { body?: { message?: string } }).body;
    const detail: PlanFeatureLockedEventDetail = { message: b?.message };
    window.dispatchEvent(
      new CustomEvent(PLAN_FEATURE_LOCKED_EVENT, { detail })
    );
  }
}
