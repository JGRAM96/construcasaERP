"use client";

import type { ReactNode } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { useAppRouter } from "@/hooks/useAppRouter";
import {
  Building2,
  Package,
  FileText,
  DollarSign,
  ChevronRight,
} from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { FinancialPlanLockedCard } from "@/components/plan/FinancialPlanLockedCard";
import { ProjectCharts } from "./ProjectCharts";
import type {
  AdminDashboardOrder,
  AdminDashboardPayroll,
  AdminDashboardProject,
  ProjectChartData,
} from "./adminDashboardTypes";
import {
  formatCurrency,
  formatDate,
  formatWeekRange,
  sumProjectBudgets,
} from "./adminDashboardFormat";

export type AdminDashboardViewProps = {
  loading: boolean;
  error: string | null;
  projects: AdminDashboardProject[];
  chartData: ProjectChartData[];
  allOrders: AdminDashboardOrder[];
  payrolls: AdminDashboardPayroll[];
  canViewReports: boolean;
  financialDashboardLocked: boolean;
  planLoading: boolean;
  /** En demo no mostrar tarjeta de plan bloqueado. */
  hideFinancialLockedCard?: boolean;
  /**
   * Transforma rutas de la app (`/projects`, …) para enlaces y navegación.
   * Por defecto se usa la ruta tal cual.
   */
  resolveHref?: (path: string) => string;
  /**
   * Navegación programática (clics en gráficas). Si se omite, `router.push(resolveHref(path))`.
   */
  navigateTo?: (path: string) => void;
  /** Solo demo: copy arriba del contenido principal (tras el encabezado). */
  demoConversionIntro?: ReactNode;
  /** Solo demo: copy debajo de las tarjetas de métricas. */
  demoConversionAfterMetrics?: ReactNode;
  /** Solo demo: nota al pie. */
  demoConversionFooter?: ReactNode;
  /** Solo demo: bloque breve de confianza (credibilidad). */
  demoConversionTrust?: ReactNode;
};

export function AdminDashboardView({
  loading,
  error,
  projects,
  chartData,
  allOrders,
  payrolls,
  canViewReports,
  financialDashboardLocked,
  planLoading,
  hideFinancialLockedCard = false,
  resolveHref,
  navigateTo,
  demoConversionIntro,
  demoConversionAfterMetrics,
  demoConversionFooter,
  demoConversionTrust,
}: AdminDashboardViewProps) {
  const router = useAppRouter();
  const resolve = resolveHref ?? ((p: string) => p);
  const push = (path: string) => {
    if (navigateTo) navigateTo(path);
    else router.push(resolve(path));
  };

  const totalObras = projects.length;
  const pedidosPendientes = allOrders.filter((o) => o.status === "pending").length;
  const presupuestoTotal = sumProjectBudgets(projects);
  const latestPayroll = payrolls[0];
  const nominaDisplay = latestPayroll
    ? typeof latestPayroll.totalAmount === "string"
      ? parseFloat(latestPayroll.totalAmount)
      : Number(latestPayroll.totalAmount)
    : 0;

  const recentOrders = allOrders.slice(0, 5);
  const recentPayrolls = payrolls.slice(0, 5);

  return (
    <div className="w-full min-w-0 max-w-6xl mx-auto px-4 sm:px-6 space-y-6 sm:space-y-8 overflow-hidden">
      <div className="w-full min-w-0 overflow-hidden flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-tuvia-dark">Dashboard</h1>
          <p className="text-sm sm:text-base text-tuvia-dark/60 mt-0.5">
            Resumen de obras, pedidos y nóminas
          </p>
        </div>
        {canViewReports && !planLoading && !financialDashboardLocked && (
          <AppLink
            href={resolve("/financial")}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-tuvia-primary hover:underline shrink-0"
          >
            Control financiero global
            <ChevronRight className="w-4 h-4" />
          </AppLink>
        )}
      </div>

      {demoConversionIntro}

      {canViewReports && !planLoading && financialDashboardLocked && !hideFinancialLockedCard && (
        <FinancialPlanLockedCard />
      )}

      {error && (
        <div className="w-full min-w-0 overflow-hidden p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm sm:text-base">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full min-w-0 overflow-hidden">
        <AppLink href={resolve("/projects")} className="block w-full min-w-0 overflow-hidden">
          <StatCard
            title="Total obras"
            value={loading ? "—" : totalObras}
            icon={Building2}
            className="hover:shadow-md transition-shadow cursor-pointer"
          />
        </AppLink>
        <AppLink
          href={resolve(projects[0] ? `/projects/${projects[0].id}/orders` : "/projects")}
          className="block w-full min-w-0 overflow-hidden"
        >
          <StatCard
            title="Pedidos pendientes"
            value={loading ? "—" : pedidosPendientes}
            icon={Package}
            className="hover:shadow-md transition-shadow cursor-pointer"
          />
        </AppLink>
        <AppLink href={resolve("/payroll")} className="block w-full min-w-0 overflow-hidden">
          <StatCard
            title="Nómina semanal"
            value={loading ? "—" : formatCurrency(nominaDisplay)}
            icon={FileText}
            className="hover:shadow-md transition-shadow cursor-pointer"
          />
        </AppLink>
        <div className="w-full min-w-0 overflow-hidden">
          <StatCard
            title="Presupuesto total"
            value={loading ? "—" : formatCurrency(presupuestoTotal)}
            icon={DollarSign}
          />
        </div>
      </div>

      {demoConversionAfterMetrics}

      {demoConversionTrust}

      {chartData.length > 0 && (
        <div className="w-full min-w-0 overflow-hidden">
          <h2 className="text-lg sm:text-xl font-semibold text-tuvia-dark mb-3 sm:mb-4">
            Resumen por obra
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 w-full min-w-0 overflow-hidden">
            {chartData.map((d) => (
              <ProjectCharts
                key={d.project.id}
                data={d}
                onCostClick={() => push(`/projects/${d.project.id}`)}
                onEstimationsClick={() => push(`/projects/${d.project.id}`)}
                onTimeClick={() => push(`/projects/${d.project.id}`)}
                onNavigateToOrders={() => push(`/projects/${d.project.id}/orders`)}
                onNavigateToPayroll={() => push("/payroll")}
                onNavigateToSubcontracts={() => push(`/projects/${d.project.id}/subcontracts`)}
              />
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 w-full min-w-0 overflow-hidden">
        <div className="rounded-lg bg-white p-4 sm:p-5 md:p-6 shadow-sm w-full min-w-0 overflow-hidden">
          <div className="flex items-center justify-between mb-4 gap-2 min-w-0">
            <h2 className="text-lg sm:text-xl font-semibold text-tuvia-dark truncate">
              Últimos pedidos
            </h2>
            {projects[0] && (
              <AppLink
                href={resolve(`/projects/${projects[0].id}/orders`)}
                className="text-sm font-medium text-tuvia-primary hover:underline inline-flex items-center gap-0.5"
              >
                Ver todos
                <ChevronRight className="w-4 h-4" />
              </AppLink>
            )}
          </div>
          {loading ? (
            <p className="text-tuvia-dark/60 text-sm sm:text-base py-6">Cargando…</p>
          ) : recentOrders.length === 0 ? (
            <p className="text-tuvia-dark/60 text-sm sm:text-base py-6">No hay pedidos recientes</p>
          ) : (
            <div className="space-y-3 w-full min-w-0 overflow-hidden">
              {recentOrders.map((o) => (
                <AppLink
                  key={o.id}
                  href={resolve(
                    o.project?.id ? `/projects/${o.project.id}/orders` : "/projects"
                  )}
                  className="block p-3 rounded-lg border border-slate-100 hover:bg-slate-50 transition-colors w-full min-w-0 overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm sm:text-base font-medium text-tuvia-dark truncate">
                        {o.items?.[0]?.materialName ?? "Pedido"} — {o.project?.name ?? "—"}
                      </p>
                      <p className="text-xs sm:text-sm text-tuvia-dark/60 mt-0.5">
                        {formatDate(o.createdAt)} ·{" "}
                        {o.status === "pending"
                          ? "Pendiente"
                          : o.status === "approved"
                            ? "Aprobado"
                            : o.status === "purchased"
                              ? "Comprado"
                              : o.status === "invoiced"
                                ? "Facturado"
                                : o.status}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-tuvia-dark/40 shrink-0" />
                  </div>
                </AppLink>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg bg-white p-4 sm:p-5 md:p-6 shadow-sm w-full min-w-0 overflow-hidden">
          <div className="flex items-center justify-between mb-3 sm:mb-4 gap-2 min-w-0">
            <h2 className="text-lg sm:text-xl font-semibold text-tuvia-dark truncate">
              Últimas nóminas
            </h2>
            <AppLink
              href={resolve("/payroll")}
              className="text-sm font-medium text-tuvia-primary hover:underline inline-flex items-center gap-0.5"
            >
              Ver todas
              <ChevronRight className="w-4 h-4" />
            </AppLink>
          </div>
          {loading ? (
            <p className="text-tuvia-dark/60 text-sm sm:text-base py-6">Cargando…</p>
          ) : recentPayrolls.length === 0 ? (
            <p className="text-tuvia-dark/60 text-sm sm:text-base py-6">No hay nóminas recientes</p>
          ) : (
            <div className="space-y-3 w-full min-w-0 overflow-hidden">
              {recentPayrolls.map((py) => (
                <AppLink
                  key={py.id}
                  href={resolve(`/payroll/${py.id}`)}
                  className="block p-3 rounded-lg border border-slate-100 hover:bg-slate-50 transition-colors w-full min-w-0 overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm sm:text-base font-medium text-tuvia-dark truncate">
                        {formatWeekRange(py.weekStart, py.weekEnd)}
                      </p>
                      <p className="text-xs sm:text-sm text-tuvia-dark/60 mt-0.5">
                        {py.project?.name ?? "—"} · {py.status === "closed" ? "Cerrada" : "Borrador"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm sm:text-base font-semibold text-tuvia-dark tabular-nums">
                        {formatCurrency(py.totalAmount)}
                      </span>
                      <ChevronRight className="w-4 h-4 text-tuvia-dark/40" />
                    </div>
                  </div>
                </AppLink>
              ))}
            </div>
          )}
        </div>
      </div>

      {demoConversionFooter}
    </div>
  );
}
