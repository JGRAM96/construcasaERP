"use client";

import { Bell, Menu } from "lucide-react";
import { GlobalMutationHint } from "@/components/ui/GlobalMutationHint";

export function Topbar({ title, onMenuClick }: { title?: string; onMenuClick?: () => void }) {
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
          {title ?? "Construcasa Obras"}
        </h1>
      </div>
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <GlobalMutationHint />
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
