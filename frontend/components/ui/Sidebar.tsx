"use client";

import { useState, useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AppLink } from "@/components/ui/AppLink";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabaseClient";
import { ORG_GATE_COOKIE_NAME } from "@/lib/orgGate";
import {
  LayoutDashboard,
  FileText,
  Building2,
  Users,
  ClipboardList,
  Package,
  Boxes,
  Truck,
  Mail,
  Shield,
  Settings,
  ChevronDown,
  Wallet,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { sidebarNavItemClass, sidebarNavSubItemClass } from "@/components/ui/sidebarStyles";
import { Logo } from "./Logo";
import { useNormalizedAppPath, usePrefixedHref } from "@/hooks/usePrefixedHref";
import { usePermissions, type AtomicPermissionFlags } from "@/hooks/useUserRole";
import { useProjectsListQuery } from "@/hooks/apiQueries";
import { clearPersistedQueryClient } from "@/lib/rqPersistence";
import { PAYROLL_ENABLED } from "@/lib/internalMode";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }> };

const CONFIG_INVITATIONS_ITEM: NavItem = {
  href: "/config/invitations",
  label: "Invitaciones",
  icon: Mail,
};

function payrollCanOperate(p: AtomicPermissionFlags): boolean {
  if (!PAYROLL_ENABLED) return false;
  return p.canCreate || p.canEdit || p.canDelete;
}

function workersCanOperate(p: AtomicPermissionFlags): boolean {
  return p.canCreate || p.canEdit || p.canDelete;
}

function attendanceCanOperate(p: AtomicPermissionFlags): boolean {
  return p.canCreate || p.canEdit;
}

function getDashboardHref(perms: Record<string, AtomicPermissionFlags>): string {
  const payroll = perms.payroll;
  const workers = perms.workers;
  const attendance = perms.attendance;
  const orders = perms.orders;
  if (payrollCanOperate(payroll)) return "/dashboard";
  if (attendanceCanOperate(attendance) || workersCanOperate(workers)) {
    return "/dashboard/resident";
  }
  if (orders.canView) return "/dashboard/compras";
  return "/dashboard";
}

function getNavItems(
  perms: Record<string, AtomicPermissionFlags>,
  firstProjectId: string | null
): NavItem[] {
  const items: NavItem[] = [];

  items.push({
    href: getDashboardHref(perms),
    label: "Dashboard",
    icon: LayoutDashboard,
  });

  if (perms.projects.canView) {
    items.push({ href: "/projects", label: "Obras", icon: Building2 });
  }

  if (perms.reports.canView) {
    items.push({ href: "/financial", label: "Finanzas", icon: Wallet });
  }

  if (payrollCanOperate(perms.payroll)) {
    items.push({ href: "/payroll", label: "Nóminas", icon: FileText });
  }

  if (perms.workers.canView || workersCanOperate(perms.workers)) {
    items.push({
      href: "/workers",
      label: "Personal",
      icon: Users,
    });
  }
  if (firstProjectId) {
    if (perms.orders.canView) {
      items.push({
        href: `/projects/${firstProjectId}/orders`,
        label: "Pedidos",
        icon: Package,
      });
    }
  }
  if (attendanceCanOperate(perms.attendance)) {
    items.push({
      href: "/attendance",
      label: "Asistencia",
      icon: ClipboardList,
    });
  }

  if (perms.orders.canView) {
    items.push({ href: "/materials", label: "Materiales", icon: Boxes });
    items.push({ href: "/suppliers", label: "Proveedores", icon: Truck });
  }

  return items;
}

type SidebarProps = {
  open?: boolean;
  onClose?: () => void;
};

export function Sidebar({ open = false, onClose }: SidebarProps) {
  const pathnameRaw = usePathname();
  const pathname = useNormalizedAppPath();
  const to = usePrefixedHref();
  const { permissions: p, organizationId } = usePermissions();
  const [logoutLoading, setLogoutLoading] = useState(false);

  const showContractTemplatesLink =
    p.contracts.canCreate || p.contracts.canEdit;
  const queryClient = useQueryClient();
  const { data: projectsData } = useProjectsListQuery(organizationId);
  const firstProjectId = useMemo(() => {
    const list = projectsData?.projects as Array<{ id: string }> | undefined;
    return list?.[0]?.id ?? null;
  }, [projectsData]);

  const navPerms = p;

  const navItems = getNavItems(navPerms, firstProjectId);

  const showConfigSection = p.projects.canView;
  const showConfigUsers = p.organization.canEdit;

  const [configOpen, setConfigOpen] = useState(false);

  useEffect(() => {
    if (pathname.startsWith("/config")) {
      setConfigOpen(true);
    }
  }, [pathname]);

  const configChildActive = pathname.startsWith("/config");

  const logoHref = to(getDashboardHref(navPerms));

  async function handleLogout() {
    if (pathnameRaw.startsWith("/demo")) {
      window.location.href = "/";
      return;
    }
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Redirección dura igual para no dejar sesión colgada en UI
    } finally {
      await clearPersistedQueryClient(queryClient);
      document.cookie = `${ORG_GATE_COOKIE_NAME}=; Max-Age=0; path=/`;
      window.location.href = "/login";
    }
  }

  const onLogoutClick = async () => {
    if (logoutLoading) return;
    setLogoutLoading(true);
    await handleLogout();
  };

  return (
    <>
      {/* Backdrop: visible on mobile when sidebar open */}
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
        <Logo variant="sidebar" href={logoHref} />
      </div>
      <nav className="flex-1 min-h-0 p-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== "/dashboard" &&
              item.href !== "/dashboard/resident" &&
              item.href !== "/dashboard/compras" &&
              pathname.startsWith(item.href));
          const isDashboardResident = item.href === "/dashboard/resident" && pathname.startsWith("/dashboard/resident");
          const isDashboardCompras = item.href === "/dashboard/compras" && pathname.startsWith("/dashboard/compras");
          const isDashboardAdmin = item.href === "/dashboard" && (pathname === "/dashboard" || pathname.startsWith("/dashboard/admin"));
          const active = isActive || isDashboardResident || isDashboardCompras || isDashboardAdmin;
          const isPayrollItem = item.href === "/payroll";
          const isPayrollActive = pathname === "/payroll";
          const payrollHistoryActive = pathname === "/payroll/history" || (pathname.startsWith("/payroll/") && pathname !== "/payroll");
          return (
            <div key={`${item.href}-${item.label}`}>
              <AppLink
                href={item.href}
                onClick={onClose}
                className={sidebarNavItemClass(active)}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                {item.label}
              </AppLink>
              {isPayrollItem && payrollCanOperate(p.payroll) && (
                <AppLink
                  href="/payroll/history"
                  onClick={onClose}
                  className={sidebarNavSubItemClass(
                    pathname === "/payroll/history" ||
                      (pathname.startsWith("/payroll/") && pathname !== "/payroll")
                  )}
                >
                  Nóminas generadas
                </AppLink>
              )}
            </div>
          );
        })}
        {showConfigSection && (
          <div className="pt-4 mt-4 border-t border-slate-100">
            <div
              className={cn(
                "flex w-full items-stretch overflow-hidden rounded-lg transition-colors",
                configChildActive && "bg-tuvia-primary/10"
              )}
            >
              <AppLink
                href="/config"
                onClick={onClose}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-sm font-medium transition-colors",
                  configChildActive
                    ? "text-tuvia-primary"
                    : "text-tuvia-dark/70 hover:bg-tuvia-light hover:text-tuvia-dark"
                )}
              >
                <Settings className="w-4 h-4 shrink-0" aria-hidden />
                <span>Configuración</span>
              </AppLink>
              <button
                type="button"
                onClick={() => setConfigOpen((o: boolean) => !o)}
                className={cn(
                  "flex shrink-0 items-center justify-center px-2 py-2.5 transition-colors",
                  configChildActive
                    ? "text-tuvia-primary hover:bg-tuvia-primary/5"
                    : "text-tuvia-dark/70 hover:bg-tuvia-light"
                )}
                aria-expanded={configOpen}
                aria-controls="sidebar-config-submenu"
                id="sidebar-config-trigger"
                aria-label={
                  configOpen
                    ? "Ocultar submenú de configuración"
                    : "Mostrar submenú de configuración"
                }
              >
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 transition-transform duration-200",
                    configOpen && "rotate-180"
                  )}
                  aria-hidden
                />
              </button>
            </div>
            {configOpen && (
              <div
                id="sidebar-config-submenu"
                role="region"
                aria-labelledby="sidebar-config-trigger"
                className="mt-1 space-y-0.5 border-l border-slate-200/90 py-1 pl-2 ml-5"
              >
                {showConfigUsers && (
                  <AppLink
                    href="/config/permissions"
                    onClick={onClose}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      pathname === "/config/permissions" ||
                        pathname.startsWith("/config/permissions/")
                        ? "bg-tuvia-primary/10 text-tuvia-primary"
                        : "text-tuvia-dark/70 hover:bg-tuvia-light hover:text-tuvia-dark"
                    )}
                  >
                    <Shield className="w-4 h-4 shrink-0" />
                    Permisos
                  </AppLink>
                )}
                {showContractTemplatesLink && (
                  <AppLink
                    href="/config/contracts"
                    onClick={onClose}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      pathname === "/config/contracts" ||
                        pathname.startsWith("/config/contracts/")
                        ? "bg-tuvia-primary/10 text-tuvia-primary"
                        : "text-tuvia-dark/70 hover:bg-tuvia-light hover:text-tuvia-dark"
                    )}
                  >
                    <FileText className="w-4 h-4 shrink-0" />
                    Plantillas
                  </AppLink>
                )}
                {showConfigUsers && (
                  <AppLink
                    href="/config/users"
                    onClick={onClose}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      pathname === "/config/users" ||
                        pathname.startsWith("/config/users/")
                        ? "bg-tuvia-primary/10 text-tuvia-primary"
                        : "text-tuvia-dark/70 hover:bg-tuvia-light hover:text-tuvia-dark"
                    )}
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    Equipo
                  </AppLink>
                )}
                <AppLink
                  href={CONFIG_INVITATIONS_ITEM.href}
                  onClick={onClose}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    pathname === CONFIG_INVITATIONS_ITEM.href ||
                      pathname.startsWith(CONFIG_INVITATIONS_ITEM.href + "/")
                      ? "bg-tuvia-primary/10 text-tuvia-primary"
                      : "text-tuvia-dark/70 hover:bg-tuvia-light hover:text-tuvia-dark"
                  )}
                >
                  <CONFIG_INVITATIONS_ITEM.icon className="w-4 h-4 shrink-0" />
                  {CONFIG_INVITATIONS_ITEM.label}
                </AppLink>
              </div>
            )}
          </div>
        )}
      </nav>
      <div className="shrink-0 border-t border-slate-100 p-4">
        <button
          type="button"
          onClick={onLogoutClick}
          disabled={logoutLoading}
          className={cn(
            sidebarNavItemClass(false),
            "disabled:cursor-not-allowed disabled:opacity-50"
          )}
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden />
          {logoutLoading ? "Cerrando sesión…" : "Cerrar sesión"}
        </button>
      </div>
      </aside>
    </>
  );
}
