"use client";

import { AppLink } from "@/components/ui/AppLink";
import { Bell, Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { ScheduleDemoButton } from "@/components/demo/ScheduleDemoModal";
import { GlobalMutationHint } from "@/components/ui/GlobalMutationHint";
import { usePermissions } from "@/hooks/useUserRole";
import { useOrganizationPlan } from "@/hooks/useUserPlan";

function planBadgeLabel(planType: string): string {
  const p = planType.toUpperCase();
  if (p === "BASIC") return "Arranque";
  if (p === "PRO") return "Crecimiento";
  if (p === "ENTERPRISE") return "Empresa";
  return planType;
}

export function Topbar({ title, onMenuClick }: { title?: string; onMenuClick?: () => void }) {
  const pathname = usePathname();
  const isDemoRoute = pathname.startsWith("/demo");
  const { organizationId, isOwner, loading: permLoading } = usePermissions();
  const { plan, loading: planLoading } = useOrganizationPlan(organizationId);
  const planLabel =
    isOwner &&
    !permLoading &&
    !planLoading &&
    plan?.planType
      ? planBadgeLabel(plan.planType)
      : null;

  return (
    <header className="h-14 border-b border-slate-200/80 bg-white flex items-center justify-between px-4 sm:px-6 shrink-0 shadow-sm gap-3">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            className="md:hidden p-2 -ml-2 rounded-lg text-tuvia-dark/70 hover:bg-tuvia-light hover:text-tuvia-dark transition-colors shrink-0"
            aria-label="Abrir menú"
          >
            <Menu className="w-6 h-6" />
          </button>
        )}
        <h1 className="text-base font-semibold text-tuvia-dark truncate">
          {title ?? "TUVIA - Constructor de Contratos"}
        </h1>
      </div>
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <GlobalMutationHint />
        {!isDemoRoute ? (
          <ScheduleDemoButton className="hidden sm:inline-flex rounded-lg border border-tuvia-primary/25 bg-tuvia-primary/5 px-3 py-1.5 text-xs font-semibold text-tuvia-primary transition hover:bg-tuvia-primary/10" />
        ) : null}
        {planLabel && (
          <AppLink
            href="/config/billing"
            className="inline-flex max-w-[6.5rem] sm:max-w-none items-center truncate rounded-full border border-tuvia-primary/25 bg-tuvia-primary/5 px-2 sm:px-2.5 py-1 text-[10px] sm:text-xs font-semibold text-tuvia-primary hover:bg-tuvia-primary/10 transition-colors"
            title="Plan actual · Ir a facturación"
          >
            {planLabel}
          </AppLink>
        )}
        <button
          type="button"
          disabled
          title="Próximamente"
          className="p-2 rounded-lg text-tuvia-dark/40 transition-colors disabled:cursor-not-allowed disabled:opacity-60"
          aria-label="Notificaciones (próximamente)"
        >
          <Bell className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
}
