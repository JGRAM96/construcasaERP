"use client";

import { useEffect, useState, useCallback } from "react";
import { AppLink } from "@/components/ui/AppLink";
import {
  ArrowLeft,
  Wallet,
  TrendingDown,
  TrendingUp,
  PieChart as PieChartIcon,
  Building2,
  Loader2,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Legend,
  Tooltip,
} from "recharts";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { useOrganizationPlan } from "@/hooks/useUserPlan";
import { useIsDemoRoute } from "@/hooks/useIsDemoRoute";
import { isOrganizationFinancialDashboardLocked } from "@/lib/planFinancial";
import { FinancialPlanLockedCard } from "@/components/plan/FinancialPlanLockedCard";
import { StatCard } from "@/components/ui/StatCard";
import { CardContainer } from "@/components/ui/CardContainer";

type OrganizationFinancialDashboard = {
  generatedAt: string;
  projectCount: number;
  totals: {
    budget: number;
    payrollCost: number;
    materialsCost: number;
    subcontractsCost: number;
    otherCosts: number;
    totalCost: number;
    varianceVsBudget: number;
    incomeAnticipo: number;
    incomeEstimaciones: number;
    profit: number;
    budgetUtilizationPercent: number | null;
  };
  projects: Array<{
    projectId: string;
    projectName: string;
    budget: number;
    payrollCost: number;
    materialsCost: number;
    subcontractsCost: number;
    otherCosts: number;
    totalCost: number;
    varianceVsBudget: number;
    incomeEstimaciones: number;
    profit: number;
  }>;
};

const COST_COLORS = {
  payroll: "#ea580c",
  materials: "#2563eb",
  subcontracts: "#7c3aed",
  other: "#64748b",
};

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatPercent(p: number | null): string {
  if (p == null || Number.isNaN(p)) return "—";
  return `${p.toFixed(1)} %`;
}

export default function FinancialDashboardPage() {
  const { organizationId } = useUserRole();
  const isDemoRoute = useIsDemoRoute();
  const { permissions: p } = usePermissions();
  const canView = p.reports.canView;
  const { plan, loading: planLoading } = useOrganizationPlan(organizationId);

  const [data, setData] = useState<OrganizationFinancialDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const planBlocksFinancialDashboard = isOrganizationFinancialDashboardLocked(
    plan,
    planLoading,
    isDemoRoute
  );

  const load = useCallback(async () => {
    if (!organizationId || !canView) {
      setLoading(false);
      return;
    }
    if (planLoading) {
      return;
    }
    if (planBlocksFinancialDashboard) {
      setLoading(false);
      setData(null);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<OrganizationFinancialDashboard>(
        "/reports/financial-dashboard",
        getApiOptions(organizationId ?? undefined)
      );
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar finanzas");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [organizationId, canView, planLoading, planBlocksFinancialDashboard]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!canView) {
    return (
      <div className="max-w-4xl mx-auto p-6 space-y-4">
        <AppLink
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver
        </AppLink>
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No tienes permiso para ver el control financiero (se requiere{" "}
          <strong>reportes → ver</strong>).
        </div>
      </div>
    );
  }

  if (planLoading) {
    return (
      <div className="max-w-6xl mx-auto space-y-6 p-4 sm:p-6">
        <AppLink
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark mb-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Dashboard
        </AppLink>
        <p className="text-tuvia-dark/60 py-12 text-center">Cargando…</p>
      </div>
    );
  }

  if (planBlocksFinancialDashboard) {
    return (
      <div className="max-w-3xl mx-auto space-y-6 p-4 sm:p-6">
        <div>
          <AppLink
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Dashboard
          </AppLink>
          <h1 className="text-2xl font-semibold text-tuvia-dark flex items-center gap-2">
            <Wallet className="w-7 h-7 text-tuvia-primary" />
            Control financiero
          </h1>
        </div>
        <FinancialPlanLockedCard />
      </div>
    );
  }

  const t = data?.totals;
  const pieData =
    t && t.totalCost > 0
      ? [
          { name: "Nómina", value: t.payrollCost, color: COST_COLORS.payroll },
          { name: "Materiales", value: t.materialsCost, color: COST_COLORS.materials },
          {
            name: "Subcontratos",
            value: t.subcontractsCost,
            color: COST_COLORS.subcontracts,
          },
          { name: "Otros", value: t.otherCosts, color: COST_COLORS.other },
        ].filter((x) => x.value > 0)
      : [];

  return (
    <div className="max-w-6xl mx-auto space-y-6 p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <AppLink
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Dashboard
          </AppLink>
          <h1 className="text-2xl font-semibold text-tuvia-dark flex items-center gap-2">
            <Wallet className="w-7 h-7 text-tuvia-primary" />
            Control financiero
          </h1>
          <p className="text-sm text-tuvia-dark/65 mt-1 max-w-2xl">
            Costos reales desde el ledger (nómina, materiales, subcontratos) frente al
            presupuesto de obra y utilidad estimada con ingresos por estimaciones.
          </p>
          {data?.generatedAt && (
            <p className="text-xs text-tuvia-dark/45 mt-2">
              Actualizado:{" "}
              {new Date(data.generatedAt).toLocaleString("es-MX", {
                dateStyle: "short",
                timeStyle: "short",
              })}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-tuvia-dark hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
          ) : (
            <PieChartIcon className="w-4 h-4" aria-hidden />
          )}
          Actualizar
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}

      {loading && !data ? (
        <p className="text-tuvia-dark/60 py-12 text-center">Cargando datos financieros…</p>
      ) : t && data ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Presupuesto total (obras)"
              value={formatCurrency(t.budget)}
              icon={Building2}
              tooltip="Suma de presupuestos registrados en cada obra."
            />
            <StatCard
              title="Costo real acumulado"
              value={formatCurrency(t.totalCost)}
              icon={TrendingDown}
              tooltip="Nómina + materiales + subcontratos + otros (gastos/ajustes) según movimientos."
            />
            <StatCard
              title="Presupuesto vs real (variación)"
              value={formatCurrency(t.varianceVsBudget)}
              icon={t.varianceVsBudget >= 0 ? TrendingUp : TrendingDown}
              tooltip="Presupuesto total menos costo real. Positivo = aún hay margen presupuestal."
            />
            <StatCard
              title="Utilidad (estimaciones − costos)"
              value={formatCurrency(t.profit)}
              icon={Wallet}
              tooltip="Solo ingresos por estimaciones cobradas, menos costo total. El anticipo no cuenta como utilidad."
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <CardContainer className="lg:col-span-2 space-y-4">
              <h2 className="text-lg font-semibold text-tuvia-dark">Desglose de costos</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div className="rounded-lg bg-orange-50 border border-orange-100 px-3 py-2">
                  <p className="text-orange-800/80 text-xs font-medium">Nómina</p>
                  <p className="font-semibold text-orange-950 tabular-nums">
                    {formatCurrency(t.payrollCost)}
                  </p>
                </div>
                <div className="rounded-lg bg-blue-50 border border-blue-100 px-3 py-2">
                  <p className="text-blue-800/80 text-xs font-medium">Materiales</p>
                  <p className="font-semibold text-blue-950 tabular-nums">
                    {formatCurrency(t.materialsCost)}
                  </p>
                </div>
                <div className="rounded-lg bg-violet-50 border border-violet-100 px-3 py-2">
                  <p className="text-violet-800/80 text-xs font-medium">Subcontratos</p>
                  <p className="font-semibold text-violet-950 tabular-nums">
                    {formatCurrency(t.subcontractsCost)}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                  <p className="text-slate-600 text-xs font-medium">Otros</p>
                  <p className="font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(t.otherCosts)}
                  </p>
                </div>
              </div>

              {t.budget > 0 && (
                <div>
                  <div className="flex justify-between text-xs text-tuvia-dark/70 mb-1">
                    <span>Uso del presupuesto (costo / presupuesto)</span>
                    <span>{formatPercent(t.budgetUtilizationPercent)}</span>
                  </div>
                  <div className="h-3 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-tuvia-primary transition-all"
                      style={{
                        width: `${Math.min(100, ((t.totalCost / t.budget) * 100) || 0)}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 grid sm:grid-cols-2 gap-2 text-sm">
                <p className="text-tuvia-dark/75">
                  <span className="font-medium text-tuvia-dark">Ingresos (estimaciones):</span>{" "}
                  {formatCurrency(t.incomeEstimaciones)}
                </p>
                <p className="text-tuvia-dark/75">
                  <span className="font-medium text-tuvia-dark">Anticipos (flujo, no utilidad):</span>{" "}
                  {formatCurrency(t.incomeAnticipo)}
                </p>
              </div>
            </CardContainer>

            <CardContainer className="min-h-[280px] flex flex-col">
              <h2 className="text-lg font-semibold text-tuvia-dark mb-2">Mix de costos</h2>
              {pieData.length === 0 ? (
                <p className="text-sm text-tuvia-dark/50 flex-1 flex items-center justify-center">
                  Sin costos registrados aún.
                </p>
              ) : (
                <div className="flex-1 w-full min-h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={48}
                        outerRadius={80}
                        paddingAngle={2}
                      >
                        {pieData.map((entry, i) => (
                          <Cell key={i} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(v) =>
                          formatCurrency(typeof v === "number" ? v : Number(v ?? 0))
                        }
                        contentStyle={{ borderRadius: 8 }}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContainer>
          </div>

          <CardContainer>
            <h2 className="text-lg font-semibold text-tuvia-dark mb-4">
              Por obra ({data.projectCount})
            </h2>
            {data.projects.length === 0 ? (
              <p className="text-sm text-tuvia-dark/60">No hay obras en la organización.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-tuvia-dark/60">
                      <th className="py-2 pr-3 font-medium">Obra</th>
                      <th className="py-2 pr-3 font-medium text-right">Presupuesto</th>
                      <th className="py-2 pr-3 font-medium text-right">Costo real</th>
                      <th className="py-2 pr-3 font-medium text-right">Variación</th>
                      <th className="py-2 pr-3 font-medium text-right">Utilidad</th>
                      <th className="py-2 font-medium text-right w-24"> </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.projects.map((row) => (
                      <tr
                        key={row.projectId}
                        className="border-b border-slate-100 hover:bg-slate-50/80"
                      >
                        <td className="py-3 pr-3 font-medium text-tuvia-dark max-w-[200px]">
                          <span className="line-clamp-2">{row.projectName}</span>
                        </td>
                        <td className="py-3 pr-3 text-right tabular-nums">
                          {formatCurrency(row.budget)}
                        </td>
                        <td className="py-3 pr-3 text-right tabular-nums text-tuvia-dark/90">
                          {formatCurrency(row.totalCost)}
                        </td>
                        <td
                          className={`py-3 pr-3 text-right tabular-nums font-medium ${
                            row.varianceVsBudget >= 0 ? "text-green-700" : "text-red-700"
                          }`}
                        >
                          {formatCurrency(row.varianceVsBudget)}
                        </td>
                        <td
                          className={`py-3 pr-3 text-right tabular-nums font-medium ${
                            row.profit >= 0 ? "text-green-700" : "text-red-700"
                          }`}
                        >
                          {formatCurrency(row.profit)}
                        </td>
                        <td className="py-3 text-right">
                          <AppLink
                            href={`/projects/${row.projectId}`}
                            className="text-tuvia-primary text-xs font-medium hover:underline"
                          >
                            Ver obra
                          </AppLink>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContainer>
        </>
      ) : (
        !loading && (
          <p className="text-tuvia-dark/60 text-center py-8">No hay datos para mostrar.</p>
        )
      )}
    </div>
  );
}
