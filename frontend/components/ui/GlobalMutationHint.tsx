"use client";

import { useIsMutating } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

/**
 * Indicador global de mutaciones activas (no bloquea la UI).
 */
export function GlobalMutationHint() {
  const count = useIsMutating();
  if (count === 0) return null;
  return (
    <div
      className="flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm pointer-events-none"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <Loader2 className="h-3 w-3 animate-spin text-tuvia-primary shrink-0" aria-hidden />
      <span className="hidden min-[400px]:inline">Guardando cambios…</span>
      <span className="inline min-[400px]:hidden">Guardando…</span>
    </div>
  );
}
