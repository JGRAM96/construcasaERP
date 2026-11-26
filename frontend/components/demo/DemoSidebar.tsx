"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  Users,
  ClipboardList,
  Package,
  Wallet,
  LogIn,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { buildDemoRegisterHrefWithLead } from "@/lib/demoRegisterUrl";
import { Logo } from "@/components/ui/Logo";
import { sidebarNavItemClass, sidebarNavSubItemClass } from "@/components/ui/sidebarStyles";
import { demoProject } from "@/demo-data/demoData";

type DemoNavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  match: (pathname: string) => boolean;
};

const DEMO_ATTENDANCE_HREF = `/demo/projects/${demoProject.id}/attendance`;

/** Misma jerarquía que el sidebar admin; rutas alineadas con `src/app/demo/*`. */
const NAV: DemoNavItem[] = [
  {
    href: "/demo",
    label: "Dashboard",
    icon: LayoutDashboard,
    match: (p) =>
      p === "/demo" ||
      p === "/demo/" ||
      p.startsWith("/demo/dashboard"),
  },
  {
    href: "/demo/financial",
    label: "Finanzas",
    icon: Wallet,
    match: (p) => p.startsWith("/demo/financial"),
  },
  {
    href: "/demo/payroll",
    label: "Nóminas",
    icon: FileText,
    match: (p) =>
      p.startsWith("/demo/payroll") || p.startsWith("/demo/recibo"),
  },
  {
    href: "/demo/workers",
    label: "Personal",
    icon: Users,
    match: (p) => p.startsWith("/demo/workers"),
  },
  {
    href: "/demo/materials",
    label: "Pedidos · materiales",
    icon: Package,
    match: (p) =>
      p.startsWith("/demo/materials") ||
      p.startsWith("/demo/suppliers") ||
      /\/demo\/projects\/[^/]+\/orders/.test(p),
  },
  {
    href: DEMO_ATTENDANCE_HREF,
    label: "Asistencia",
    icon: ClipboardList,
    match: (p) =>
      p.includes("/attendance") && p.startsWith("/demo/projects"),
  },
];

type DemoSidebarProps = {
  open?: boolean;
  onClose?: () => void;
};

export function DemoSidebar({ open = false, onClose }: DemoSidebarProps) {
  const pathname = usePathname();
  const registerHref = buildDemoRegisterHrefWithLead("demo_nav", pathname);

  return (
    <>
      <div
        role="button"
        tabIndex={-1}
        aria-label="Cerrar menú"
        onClick={onClose}
        onKeyDown={(e) => e.key === "Escape" && onClose?.()}
        className={cn(
          "fixed inset-0 z-30 bg-black/50 transition-opacity md:hidden",
          open ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
      />
      <aside
        className={cn(
          "fixed left-0 top-0 h-full z-40 w-64 bg-white flex flex-col shadow-lg transition-transform duration-200 ease-in-out",
          "md:relative md:translate-x-0 md:shadow-sm md:border-r md:border-slate-200/80",
          open ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        )}
      >
        <div className="p-5 border-b border-slate-100">
          <Logo variant="sidebar" href="/demo" />
        </div>
        <nav className="flex-1 min-h-0 p-4 space-y-1 overflow-y-auto" aria-label="Navegación demo">
          {NAV.map((item) => {
            const active = item.match(pathname);
            const isPayrollNav = item.href === "/demo/payroll";
            const subReceiptActive = pathname.startsWith("/demo/recibo");

            return (
              <div key={item.label}>
                <Link
                  href={item.href}
                  prefetch={false}
                  onClick={onClose}
                  className={sidebarNavItemClass(active)}
                >
                  <item.icon className="w-4 h-4 shrink-0" aria-hidden />
                  {item.label}
                </Link>
                {isPayrollNav && (
                  <Link
                    href="/demo/recibo"
                    prefetch={false}
                    onClick={onClose}
                    className={sidebarNavSubItemClass(subReceiptActive)}
                  >
                    Recibo semanal (PDF)
                  </Link>
                )}
              </div>
            );
          })}
        </nav>
        <div className="shrink-0 border-t border-slate-100 p-4 space-y-2">
          <Link
            href={registerHref}
            prefetch={false}
            className={sidebarNavItemClass(false)}
          >
            <LogIn className="h-4 w-4 shrink-0" aria-hidden />
            Crear cuenta
          </Link>
          <p className="px-3 text-[11px] leading-snug text-tuvia-dark/45">
            Vista demo con datos locales. Sin sesión ni API.
          </p>
        </div>
      </aside>
    </>
  );
}
