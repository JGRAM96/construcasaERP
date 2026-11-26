"use client";

import { AppLink } from "@/components/ui/AppLink";
import { Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { CardContainer } from "@/components/ui/CardContainer";
import { useIsDemoRoute } from "@/hooks/useIsDemoRoute";

type FinancialPlanLockedCardProps = {
  /** Destino del CTA (p. ej. configuración / organizaciones) */
  upgradeHref?: string;
  className?: string;
};

/**
 * Cuando el plan no incluye tablero financiero global / módulo financiero (p. ej. BASIC).
 * Evita pantalla vacía o error crudo tras 403.
 */
export function FinancialPlanLockedCard({
  upgradeHref = "/config",
  className = "",
}: FinancialPlanLockedCardProps) {
  const isDemoRoute = useIsDemoRoute();
  if (isDemoRoute) return null;

  return (
    <CardContainer className={`border border-amber-100 bg-amber-50/80 ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="rounded-lg bg-amber-100/80 p-3 self-start">
          <Wallet className="w-8 h-8 text-amber-800" aria-hidden />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <h2 className="text-lg font-semibold text-tuvia-dark">Control financiero</h2>
          <p className="text-sm text-tuvia-dark/75 leading-relaxed">
            Disponible en plan PRO
          </p>
          <div className="pt-2">
            <AppLink
              href={upgradeHref}
              className={cn(
                "inline-flex w-full sm:w-auto items-center justify-center rounded-lg bg-tuvia-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-tuvia-primary/90 focus:outline-none focus:ring-2 focus:ring-tuvia-primary focus:ring-offset-2"
              )}
            >
              Actualizar plan
            </AppLink>
          </div>
        </div>
      </div>
    </CardContainer>
  );
}
