"use client";

import { Loader2 } from "lucide-react";

/** Indicador no intrusivo: refetch en background (isRefetching), sin bloquear la UI. */
export function QueryListRefreshHint({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs text-slate-500 shrink-0"
      aria-live="polite"
    >
      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
      Actualizando…
    </span>
  );
}
