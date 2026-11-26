"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Menu } from "lucide-react";
import { buildDemoRegisterHrefWithLead } from "@/lib/demoRegisterUrl";

type DemoTopbarProps = {
  title?: string;
  onMenuClick?: () => void;
};

export function DemoTopbar({ title, onMenuClick }: DemoTopbarProps) {
  const pathname = usePathname();
  const registerHref = buildDemoRegisterHrefWithLead("demo_nav", pathname);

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
          {title ?? "Dashboard"}
        </h1>
      </div>
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <span className="hidden sm:inline-flex rounded-full border border-tuvia-primary/25 bg-tuvia-primary/5 px-2.5 py-1 text-[10px] font-semibold text-tuvia-primary">
          Demo
        </span>
        <Link
          href={registerHref}
          prefetch={false}
          className="text-xs font-semibold text-tuvia-primary hover:underline sm:hidden"
        >
          Registrarse
        </Link>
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
