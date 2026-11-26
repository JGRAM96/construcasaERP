"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { usePathname } from "next/navigation";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { useUserRole, usePermissions } from "@/hooks/useUserRole";
import { useProjectsListQuery } from "@/hooks/apiQueries";
import { useOrganizationPlan } from "@/hooks/useUserPlan";
import {
  isOrganizationFinancialDashboardLocked,
  organizationHasFinancialLedgerApiAccess,
} from "@/lib/planFinancial";
import { AdminDashboardView } from "@/components/dashboard/AdminDashboardView";
import {
  DashboardDemoIntro,
  DashboardDemoAfterMetrics,
  DashboardDemoDisclaimer,
  DashboardDemoRegisterCta,
  DemoTrustConfidenceBlock,
} from "@/components/demo/demoConversionCopy";
import type {
  AdminDashboardOrder,
  AdminDashboardPayroll,
  AdminDashboardProject,
  FinancialMovement,
  ProjectChartData,
} from "@/components/dashboard/adminDashboardTypes";

export default function AdminDashboardPage() {
  const pathname = usePathname();
  const isDemoRoute = pathname.startsWith("/demo");
  const showDemoConversionCopy =
    isDemoRoute && pathname.includes("/dashboard/admin");
  const { organizationId } = useUserRole();
  const { permissions: perms } = usePermissions();
  const { plan, loading: planLoading } = useOrganizationPlan(organizationId);
  const financialDashboardLocked = isOrganizationFinancialDashboardLocked(
    plan,
    planLoading,
    isDemoRoute
  );
  const canFetchFinancialLedger = organizationHasFinancialLedgerApiAccess(
    plan,
    planLoading,
    isDemoRoute
  );
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const {
    data: projectsRes,
    isPending: projectsPending,
    isError: projectsQueryError,
  } = useProjectsListQuery(organizationId);
  const projects: AdminDashboardProject[] =
    (projectsRes?.projects as AdminDashboardProject[] | undefined) ?? [];
  const [allOrders, setAllOrders] = useState<AdminDashboardOrder[]>([]);
  const [payrolls, setPayrolls] = useState<AdminDashboardPayroll[]>([]);
  const [chartData, setChartData] = useState<ProjectChartData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!organizationId) return;
    if (projectsQueryError) {
      setError("Error al cargar obras");
      setLoading(false);
      return;
    }
    if (projectsPending && projects.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const projs = projects;
      const payrollRes = await apiClient.get<{ payrolls: AdminDashboardPayroll[] }>(
        "/payroll",
        opts
      );
      setPayrolls(payrollRes.payrolls ?? []);

      const ordersRes = await Promise.all(
        projs.map((p) =>
          apiClient
            .get<{ orders: AdminDashboardOrder[] }>(`/projects/${p.id}/orders`, opts)
            .then((r) => ({ projectId: p.id, projectName: p.name, orders: r.orders ?? [] }))
        )
      );

      const ordersWithProject = ordersRes
        .flatMap(({ projectId, projectName, orders }) =>
          orders.map((o) => ({ ...o, project: { id: projectId, name: projectName } }))
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setAllOrders(ordersWithProject);

      const chartDataRes = await Promise.all(
        projs.map(async (p) => {
          const [fullProject, financial, resident, movementsRes] = await Promise.all([
            apiClient.get<AdminDashboardProject>(`/projects/${p.id}`, opts).catch(() => p),
            canFetchFinancialLedger
              ? apiClient
                  .get<{
                    budget: number;
                    materialsCost: number;
                    laborCost: number;
                    subcontractsCost?: number;
                    otherCosts: number;
                    income?: number;
                    profit?: number;
                    incomeBreakdown?: { anticipo: number; estimacion: number };
                    costBreakdown?: {
                      materials: number;
                      labor: number;
                      subcontracts: number;
                      other: number;
                    };
                  }>(`/reports/projects/${p.id}/financial-summary`, opts).catch(() => null)
              : Promise.resolve(null),
            apiClient
              .get<{
                estimations: { totalEstimated: number };
                project: { budgetAmount: number };
              }>(`/projects/${p.id}/resident-summary?skipWeather=1`, opts)
              .catch(() => null),
            canFetchFinancialLedger
              ? apiClient
                  .get<{ movements: FinancialMovement[] }>(
                    `/projects/${p.id}/financial-movements`,
                    opts
                  )
                  .catch(() => ({ movements: [] }))
              : Promise.resolve({ movements: [] }),
          ]);
          const proj = fullProject as AdminDashboardProject;
          const budget = Number(proj.budgetAmount) || 0;
          const extension = Number(proj.contractExtensionAmount ?? 0) || 0;
          const cost = financial
            ? financial.materialsCost +
              financial.laborCost +
              (financial.subcontractsCost ?? 0) +
              financial.otherCosts
            : 0;
          const income = financial ? Number(financial.income ?? 0) : 0;
          const profit = financial ? Number(financial.profit ?? 0) : 0;
          const incomeBreakdown = financial?.incomeBreakdown ?? {
            anticipo: 0,
            estimacion: 0,
          };
          const costBreakdown = financial?.costBreakdown ?? {
            materials: 0,
            labor: 0,
            subcontracts: 0,
            other: 0,
          };
          const movements = movementsRes?.movements ?? [];
          const start = proj.startDate ? new Date(proj.startDate) : null;
          const end = proj.endDate ? new Date(proj.endDate) : null;
          const originalDays =
            start && end
              ? Math.max(
                  0,
                  Math.ceil(
                    (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
                  )
                )
              : 0;
          const extDays = Number(proj.contractExtensionDays ?? 0) || 0;
          const totalDays = originalDays + extDays;
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          if (start) start.setHours(0, 0, 0, 0);
          const elapsedDays = start
            ? Math.max(
                0,
                Math.min(
                  totalDays,
                  Math.ceil(
                    (today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
                  )
                )
              )
            : 0;
          const remainingDays = totalDays - elapsedDays;
          const collected = resident?.estimations?.totalEstimated ?? 0;
          const remainingEst = Math.max(0, budget + extension - collected);
          return {
            project: proj,
            budget,
            extension,
            cost,
            income,
            profit,
            incomeBreakdown,
            costBreakdown,
            movements,
            originalDays,
            extDays,
            elapsedDays,
            remainingDays,
            collected: Math.min(collected, budget + extension),
            remainingEst,
          };
        })
      );
      setChartData(chartDataRes);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar");
    } finally {
      setLoading(false);
    }
  }, [
    organizationId,
    projects,
    projectsPending,
    projectsQueryError,
    opts,
    canFetchFinancialLedger,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!organizationId) {
    return (
      <div className="w-full min-w-0 max-w-6xl mx-auto p-4 overflow-hidden">
        <p className="text-tuvia-dark/60 text-center py-12 text-sm sm:text-base">
          Cargando organización…
        </p>
      </div>
    );
  }

  return (
    <AdminDashboardView
      loading={loading}
      error={error}
      projects={projects}
      chartData={chartData}
      allOrders={allOrders}
      payrolls={payrolls}
      canViewReports={perms.reports.canView}
      financialDashboardLocked={financialDashboardLocked}
      planLoading={planLoading}
      demoConversionIntro={
        showDemoConversionCopy ? <DashboardDemoIntro /> : undefined
      }
      demoConversionAfterMetrics={
        showDemoConversionCopy ? <DashboardDemoAfterMetrics /> : undefined
      }
      demoConversionTrust={
        showDemoConversionCopy ? <DemoTrustConfidenceBlock /> : undefined
      }
      demoConversionFooter={
        showDemoConversionCopy ? (
          <>
            <DashboardDemoDisclaimer />
            <DashboardDemoRegisterCta />
          </>
        ) : undefined
      }
    />
  );
}
