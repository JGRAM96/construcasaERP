"use client";

import { useEffect, useState, useRef, useMemo } from "react";
import { useParams } from "next/navigation";
import { useAppRouter } from "@/hooks/useAppRouter";
import { AppLink } from "@/components/ui/AppLink";
import {
  DollarSign,
  Package,
  Users,
  ClipboardList,
  Calendar,
  FileText,
  MapPin,
  Pencil,
  Trash2,
  Calculator,
  PlusCircle,
  X,
  CheckCircle,
} from "lucide-react";
import { CardContainer } from "@/components/ui/CardContainer";
import { StatCard } from "@/components/ui/StatCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { apiClient, createIdempotencySlot } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { useOrganizationPlan } from "@/hooks/useUserPlan";
import { organizationHasFinancialLedgerApiAccess } from "@/lib/planFinancial";
import { PayrollContractPrecheck } from "@/components/PayrollContractPrecheck";
import { toWeekStartParam, toDateKeyLocal } from "@/lib/utils";
import { EmptyPayrollConfirmModal } from "@/components/EmptyPayrollConfirmModal";
import { EMPTY_PAYROLL_WARNING } from "@/lib/payrollConstants";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

function getWeekStart(date: Date): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  return toDateKeyLocal(d);
}

function PayrollSection({
  projectId,
  organizationId,
}: {
  projectId: string;
  organizationId: string | null | undefined;
}) {
  const router = useAppRouter();
  const { permissions: perm } = usePermissions();
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()));
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [emptyPayrollConfirmOpen, setEmptyPayrollConfirmOpen] = useState(false);
  const generatingPayrollRef = useRef(false);
  const opts = organizationId ? { organizationId } : undefined;

  const executeGenerate = async (force: boolean) => {
    if (generatingPayrollRef.current) return;
    generatingPayrollRef.current = true;
    setGenerating(true);
    setGenError(null);
    try {
      const weekParam = toWeekStartParam(weekStart);
      const res = force
        ? await apiClient.post<{ id?: string; payrollId?: string }>(
            `/payroll/generate/force`,
            { projectId, weekStart: weekParam },
            opts
          )
        : await apiClient.post<{ id?: string; payrollId?: string }>(
            `/projects/${projectId}/payroll/generate`,
            { weekStart: weekParam },
            opts
          );
      const payrollId = res.id ?? res.payrollId;
      if (payrollId) router.push(`/payroll/${payrollId}`);
      setEmptyPayrollConfirmOpen(false);
    } catch (e) {
      if (
        !force &&
        e instanceof Error &&
        e.message === EMPTY_PAYROLL_WARNING
      ) {
        setEmptyPayrollConfirmOpen(true);
      } else {
        setGenError(e instanceof Error ? e.message : "Error al generar nómina");
      }
    } finally {
      generatingPayrollRef.current = false;
      setGenerating(false);
    }
  };

  const handleGenerate = () => {
    void executeGenerate(false);
  };

  return (
    <div>
      <h2 className="text-lg font-semibold text-tuvia-dark mb-4">
        Nóminas de la obra
      </h2>
      <CardContainer className="space-y-4">
        {organizationId && (
          <PayrollContractPrecheck
            projectId={projectId}
            weekStart={weekStart}
            apiOptions={{ organizationId }}
            canViewWarnings={perm.payroll.canView}
            canAutoGenerate={perm.payroll.canCreate && perm.contracts.canCreate}
          />
        )}
        <div className="flex flex-wrap items-center gap-3">
          <AppLink
            href="/payroll"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <FileText className="w-4 h-4" />
            Ver nóminas
          </AppLink>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={weekStart}
              onChange={(e) => setWeekStart(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <PrimaryButton onClick={handleGenerate} disabled={generating}>
              <Calculator className="w-4 h-4" />
              {generating ? "Generando…" : "Generar nómina"}
            </PrimaryButton>
          </div>
        </div>
        {genError && (
          <p className="text-sm text-red-600">{genError}</p>
        )}
      </CardContainer>
      <EmptyPayrollConfirmModal
        open={emptyPayrollConfirmOpen}
        onCancel={() => setEmptyPayrollConfirmOpen(false)}
        onConfirm={() => void executeGenerate(true)}
        confirming={generating}
      />
    </div>
  );
}

type Project = {
  id: string;
  name: string;
  clientName: string;
  location: string | null;
  budgetAmount?: number | string;
  contractExtensionAmount?: number | string | null;
  startDate: string | null;
  endDate: string | null;
  contractExtensionDays?: number | null;
  status: string;
};

type FinancialSummary = {
  budget: number;
  materialsCost: number;
  laborCost: number;
  subcontractsCost: number;
  otherCosts: number;
  totalCost: number;
  marginEstimated: number;
  income?: number;
  profit?: number;
  incomeBreakdown?: { anticipo: number; estimacion: number };
};

/** Semana = lunes (YYYY-MM-DD), costos desde movimientos del ledger */
type CostHistoryWeek = {
  week: string;
  payroll: number;
  materials: number;
  subcontracts: number;
  total: number;
};

const COST_HISTORY_COLORS = {
  payroll: "#ea580c",
  materials: "#2563eb",
  subcontracts: "#7c3aed",
};

type Estimation = {
  id: string;
  amount: number;
  estimationDate: string;
  pdfUrl: string | null;
  isPaid: boolean;
  createdAt: string;
};

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(value);
}

function formatCompact(value: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

const ALL_NAV_CARDS = [
  { href: "orders", label: "Pedidos de material", icon: Package },
  { href: "workers", label: "Personal", icon: Users },
  { href: "attendance", label: "Asistencia", icon: ClipboardList },
  { href: "subcontracts", label: "Subcontratos", icon: DollarSign },
  { href: "/payroll", label: "Nómina", icon: FileText },
];

export default function ProjectDashboardPage() {
  const params = useParams();
  const router = useAppRouter();
  const id = params.id as string;
  const { organizationId } = useUserRole();
  const { permissionsReady, permissions: perm } = usePermissions();
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const { plan, loading: planLoading } = useOrganizationPlan(organizationId);
  const canFetchFinancialLedger = organizationHasFinancialLedgerApiAccess(
    plan,
    planLoading,
    false
  );

  const showSubcontracts = permissionsReady && perm.subcontracts.canView;

  const canEditProject = perm.projects.canEdit;
  const [project, setProject] = useState<Project | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [incomeModalOpen, setIncomeModalOpen] = useState(false);
  const [incomeSubmitting, setIncomeSubmitting] = useState(false);
  const [incomeError, setIncomeError] = useState<string | null>(null);
  const [incomeSuccess, setIncomeSuccess] = useState(false);
  const [incomeForm, setIncomeForm] = useState({ amount: "", subtype: "anticipo" as "anticipo" | "estimacion", concept: "" });
  const [estimations, setEstimations] = useState<Estimation[]>([]);
  const [markPaidModalOpen, setMarkPaidModalOpen] = useState(false);
  const [markPaidEstimation, setMarkPaidEstimation] = useState<Estimation | null>(null);
  const [markPaidAmount, setMarkPaidAmount] = useState("");
  const [markPaidSubmitting, setMarkPaidSubmitting] = useState(false);
  const [markPaidError, setMarkPaidError] = useState<string | null>(null);
  const [incomeIdempotency] = useState(createIdempotencySlot);
  const [markPaidIdempotency] = useState(createIdempotencySlot);
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [costHistory, setCostHistory] = useState<CostHistoryWeek[]>([]);
  const [costHistoryLoading, setCostHistoryLoading] = useState(false);
  const [totalEstimationsCollected, setTotalEstimationsCollected] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const navCards = ALL_NAV_CARDS.filter((c) => {
    if (c.href === "workers") {
      return (
        perm.workers.canCreate ||
        perm.workers.canEdit ||
        perm.workers.canDelete
      );
    }
    if (c.href === "attendance") {
      return perm.attendance.canCreate || perm.attendance.canEdit;
    }
    if (c.href === "subcontracts") return showSubcontracts;
    if (c.href === "/payroll") {
      return (
        perm.payroll.canCreate || perm.payroll.canEdit || perm.payroll.canDelete
      );
    }
    if (c.href === "orders") return perm.orders.canView;
    return true;
  });

  const handleDeleteProject = async () => {
    if (!project?.id) return;
    setDeleting(true);
    setError(null);
    try {
      await apiClient.delete(`/projects/${project.id}`, opts);
      router.replace("/projects");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al eliminar obra");
      setDeleteModalOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const refetchFinancialSummary = async () => {
    if (!perm.financial.canView || !id || !canFetchFinancialLedger) return;
    try {
      const summaryData = await apiClient.get<FinancialSummary>(`/reports/projects/${id}/financial-summary`, opts);
      setSummary(summaryData);
    } catch {
      // Non-blocking
    }
    try {
      const hist = await apiClient.get<CostHistoryWeek[]>(`/projects/${id}/cost-history`, opts);
      setCostHistory(Array.isArray(hist) ? hist : []);
    } catch {
      setCostHistory([]);
    }
  };

  const refetchEstimations = async () => {
    if (!id) return;
    try {
      const data = await apiClient.get<{ estimations: Estimation[] }>(`/projects/${id}/estimations`, opts);
      setEstimations(data.estimations ?? []);
    } catch {
      setEstimations([]);
    }
  };

  const refetchResidentSummary = async () => {
    if (!id) return;
    try {
      const residentData = await apiClient.get<{ estimations: { totalEstimated: number } }>(
          `/projects/${id}/resident-summary?skipWeather=1`,
          opts
        );
      setTotalEstimationsCollected(residentData.estimations?.totalEstimated ?? 0);
    } catch {
      setTotalEstimationsCollected(0);
    }
  };

  const handleRegisterIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    setIncomeError(null);
    setIncomeSuccess(false);
    const amountNum = parseFloat(incomeForm.amount);
    if (!incomeForm.amount.trim() || isNaN(amountNum) || amountNum <= 0) {
      setIncomeError("El monto debe ser mayor a 0");
      return;
    }
    if (!incomeForm.concept.trim()) {
      setIncomeError("El concepto es requerido");
      return;
    }
    setIncomeSubmitting(true);
    try {
      await apiClient.post(
        `/projects/${id}/income`,
        {
          amount: amountNum,
          subtype: incomeForm.subtype,
          concept: incomeForm.concept.trim(),
        },
        { ...opts, idempotency: incomeIdempotency }
      );
      setIncomeSuccess(true);
      setIncomeForm({ amount: "", subtype: "anticipo", concept: "" });
      await refetchFinancialSummary();
      setTimeout(() => {
        setIncomeModalOpen(false);
        setIncomeSuccess(false);
      }, 1200);
    } catch (e) {
      setIncomeError(e instanceof Error ? e.message : "Error al registrar ingreso");
    } finally {
      setIncomeSubmitting(false);
    }
  };

  const handleMarkPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!markPaidEstimation) return;
    setMarkPaidError(null);
    const amountNum = parseFloat(markPaidAmount);
    if (!markPaidAmount.trim() || isNaN(amountNum) || amountNum <= 0) {
      setMarkPaidError("El monto debe ser mayor a 0");
      return;
    }
    setMarkPaidSubmitting(true);
    try {
      await apiClient.post(
        `/projects/${id}/estimations/${markPaidEstimation.id}/mark-paid`,
        { amount: amountNum },
        { ...opts, idempotency: markPaidIdempotency }
      );
      setEstimations((prev) =>
        prev.map((est) =>
          est.id === markPaidEstimation.id ? { ...est, isPaid: true } : est
        )
      );
      setMarkPaidModalOpen(false);
      setMarkPaidEstimation(null);
      setMarkPaidAmount("");
      await refetchFinancialSummary();
      await refetchResidentSummary();
    } catch (e) {
      setMarkPaidError(e instanceof Error ? e.message : "Error al marcar como cobrada");
    } finally {
      setMarkPaidSubmitting(false);
    }
  };

  const openMarkPaidModal = (est: Estimation) => {
    setMarkPaidEstimation(est);
    setMarkPaidAmount(String(est.amount));
    setMarkPaidError(null);
    setMarkPaidModalOpen(true);
  };

  useEffect(() => {
    if (!id) return;

    async function fetchData() {
      setLoading(true);
      setError(null);
      try {
        try {
          const projectData = await apiClient.get<Project>(`/projects/${id}`, opts);
          setProject(projectData);
        } catch (e) {
          const err = e as Error & { status?: number };
          if (err.status === 404) router.replace("/projects");
          throw e;
        }

        if (perm.financial.canView && canFetchFinancialLedger) {
          setCostHistoryLoading(true);
          try {
            const summaryData = await apiClient.get<FinancialSummary>(`/reports/projects/${id}/financial-summary`, opts);
            setSummary(summaryData);
          } catch {
            // Summary fetch failed; non-blocking
          }
          try {
            const hist = await apiClient.get<CostHistoryWeek[]>(`/projects/${id}/cost-history`, opts);
            setCostHistory(Array.isArray(hist) ? hist : []);
          } catch {
            setCostHistory([]);
          } finally {
            setCostHistoryLoading(false);
          }
        }

        try {
          const residentData = await apiClient.get<{
            estimations: { totalEstimated: number };
          }>(`/projects/${id}/resident-summary?skipWeather=1`, opts);
          setTotalEstimationsCollected(residentData.estimations?.totalEstimated ?? 0);
        } catch {
          setTotalEstimationsCollected(0);
        }

        if (perm.estimations.canView) {
          try {
            const estData = await apiClient.get<{ estimations: Estimation[] }>(`/projects/${id}/estimations`, opts);
            setEstimations(estData.estimations ?? []);
          } catch {
            setEstimations([]);
          }
        }
      } catch (e) {
        const err = e as Error & { status?: number };
        if (err.status === 404) router.replace("/projects");
        setError(err instanceof Error ? err.message : "Error al cargar");
      } finally {
        setLoading(false);
      }
    }
        fetchData();
  }, [
    id,
    router,
    perm.financial.canView,
    perm.estimations.canView,
    organizationId,
    opts,
    canFetchFinancialLedger,
  ]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <p className="text-tuvia-dark/60">Cargando…</p>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="max-w-5xl mx-auto">
        <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-red-700">
          {error}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold text-tuvia-dark">{project.name}</h1>
          {canEditProject && (
            <AppLink
              href={`/projects/${project.id}/edit`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-tuvia-primary text-white rounded-lg hover:bg-tuvia-primary/90 transition-colors text-sm font-medium"
            >
              <Pencil className="w-4 h-4" />
              Editar obra
            </AppLink>
          )}
          {perm.projects.canDelete && (
            <button
              type="button"
              onClick={() => setDeleteModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 border border-red-200 text-red-600 rounded-lg hover:bg-red-50 transition-colors text-sm font-medium"
            >
              <Trash2 className="w-4 h-4" />
              Eliminar obra
            </button>
          )}
          {perm.financial.canApprove && (
            <button
              type="button"
              onClick={() => setIncomeModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 border border-green-200 text-green-700 bg-green-50 rounded-lg hover:bg-green-100 transition-colors text-sm font-medium"
            >
              <PlusCircle className="w-4 h-4" />
              Registrar ingreso
            </button>
          )}
        </div>
        <p className="text-tuvia-dark/70 mt-0.5">Cliente: {project.clientName}</p>
        {project.location && (
          <p className="text-sm text-tuvia-dark/60">{project.location}</p>
        )}

        {perm.financial.canView && (
          <>
            {/* Presupuesto + costos (requiere resumen financiero) */}
            {(() => {
              const budget = Number(project.budgetAmount) || 0;
              const extension = Number(project.contractExtensionAmount ?? 0) || 0;
              const total = budget + extension;
              const cost = summary
                ? summary.materialsCost + summary.laborCost + (summary.subcontractsCost ?? 0) + summary.otherCosts
                : 0;
              const costPct = total > 0 ? (Math.min(cost, total) / total) * 100 : 0;
              const remainingBudget = Math.max(0, budget - cost);
              const remainingExt = Math.max(0, extension - Math.max(0, cost - budget));
              const bluePct = total > 0 ? (remainingBudget / total) * 100 : (total > 0 ? (budget / total) * 100 : 100);
              const greenPct = total > 0 ? (remainingExt / total) * 100 : (total > 0 ? (extension / total) * 100 : 0);
              const budgetPct = total > 0 ? (budget / total) * 100 : 100;
              const extPct = total > 0 ? (extension / total) * 100 : 0;
              const brk = summary?.incomeBreakdown ?? { anticipo: 0, estimacion: 0 };
              const dineroDisponible = brk.anticipo + brk.estimacion;
              const ingresosReales = brk.estimacion;
              const profit = summary ? Number(summary.profit ?? 0) : 0;
              const costPctLabel = total > 0 ? `${((cost / total) * 100).toFixed(1)}%` : "0%";
              return (
                <div className="mt-4 space-y-2">
                  <p className="text-sm font-medium text-tuvia-dark">Presupuesto</p>
                  <p className="text-xs text-tuvia-dark/70">
                    Presupuesto original: {formatCurrency(budget)}
                    {extension > 0 && <> · Ampliación: {formatCurrency(extension)}</>}
                    {" · Total: "}{formatCurrency(total)}
                    {summary != null && (
                      <>
                        {" · Lo que has gastado: "}{formatCurrency(cost)}
                        {" · Dinero disponible: "}{formatCurrency(dineroDisponible)}
                        {" · Ingresos reales: "}{formatCurrency(ingresosReales)}
                        {" · Lo que te queda: "}
                        <span
                          className={`font-medium ${
                            profit > 0 ? "text-green-600" : profit < 0 ? "text-red-600" : "text-tuvia-dark"
                          }`}
                        >
                          {formatCurrency(profit)}
                        </span>
                        {" · "}<span className="font-medium">{costPctLabel}</span>
                      </>
                    )}
                  </p>
                  <div className="h-2.5 w-full rounded overflow-hidden flex bg-slate-200">
                    {summary != null && costPct > 0 && (
                      <div
                        className="h-full bg-black shrink-0"
                        style={{ width: `${costPct}%` }}
                      />
                    )}
                    {summary != null ? (
                      <>
                        {bluePct > 0 && (
                          <div
                            className="h-full bg-blue-500 shrink-0"
                            style={{ width: `${bluePct}%` }}
                          />
                        )}
                        {greenPct > 0 && (
                          <div
                            className="h-full bg-green-500 shrink-0"
                            style={{ width: `${greenPct}%` }}
                          />
                        )}
                      </>
                    ) : (
                      <>
                        <div
                          className="h-full bg-blue-500 shrink-0"
                          style={{ width: `${budgetPct}%` }}
                        />
                        {extPct > 0 && (
                          <div
                            className="h-full bg-green-500 shrink-0"
                            style={{ width: `${extPct}%` }}
                          />
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })()}
          </>
        )}

        {/* Time bar */}
        {project.startDate && project.endDate && (() => {
          const start = new Date(project.startDate);
          const end = new Date(project.endDate);
          const originalDays = Math.max(0, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
          const extDays = Number(project.contractExtensionDays ?? 0) || 0;
          const totalDays = originalDays + extDays;
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          start.setHours(0, 0, 0, 0);
          const elapsedDays = Math.max(
            0,
            Math.min(totalDays, Math.ceil((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)))
          );
          const remainingDays = totalDays - elapsedDays;
          const elapsedPct = totalDays > 0 ? Math.min(100, (elapsedDays / totalDays) * 100) : 0;
          const remainingOriginal = Math.max(0, originalDays - elapsedDays);
          const remainingExt = Math.max(0, extDays - Math.max(0, elapsedDays - originalDays));
          const bluePct = totalDays > 0 ? (remainingOriginal / totalDays) * 100 : 0;
          const greenPct = totalDays > 0 ? (remainingExt / totalDays) * 100 : 0;
          return (
            <div className="mt-4 space-y-2">
              <p className="text-sm font-medium text-tuvia-dark">Duración</p>
              <p className="text-xs text-tuvia-dark/70">
                Duración original: {originalDays} días
                {extDays > 0 && <> · Ampliación: {extDays} días</>}
                {" · Total: "}{totalDays} días
                {" · Días transcurridos: "}{elapsedDays}
                {" · Restantes: "}{remainingDays}
              </p>
              <div className="h-2.5 w-full rounded overflow-hidden flex bg-slate-200">
                {elapsedPct > 0 && (
                  <div
                    className="h-full bg-black shrink-0"
                    style={{ width: `${elapsedPct}%` }}
                  />
                )}
                {bluePct > 0 && (
                  <div
                    className="h-full bg-blue-500 shrink-0"
                    style={{ width: `${bluePct}%` }}
                  />
                )}
                {greenPct > 0 && (
                  <div
                    className="h-full bg-green-500 shrink-0"
                    style={{ width: `${greenPct}%` }}
                  />
                )}
              </div>
            </div>
          );
        })()}

        {/* Collected vs budget bar */}
        {perm.financial.canView && (() => {
          const budget = Number(project.budgetAmount) || 0;
          const extension = Number(project.contractExtensionAmount ?? 0) || 0;
          const total = budget + extension;
          const collected = Math.min(totalEstimationsCollected, total);
          const available = total - collected;
          const remainingBudget = Math.max(0, budget - collected);
          const remainingExtension = Math.max(0, extension - Math.max(0, collected - budget));
          const collectedPct = total > 0 ? (collected / total) * 100 : 0;
          const bluePct = total > 0 ? (remainingBudget / total) * 100 : 0;
          const greenPct = total > 0 ? (remainingExtension / total) * 100 : 0;
          const pctLabel = total > 0 ? `${((collected / total) * 100).toFixed(1)}%` : "0%";
          return (
            <div className="mt-4 space-y-2">
              <p className="text-sm font-medium text-tuvia-dark">Cobranza vs contrato</p>
              <p className="text-xs text-tuvia-dark/70">
                Cobrado: {formatCurrency(collected)}
                {" · Disponible: "}{formatCurrency(available)}
                {" · Total contrato: "}{formatCurrency(total)}
                {" · "}<span className="font-medium">{pctLabel}</span>
              </p>
              <div className="h-2.5 w-full rounded overflow-hidden flex bg-slate-200">
                {collectedPct > 0 && (
                  <div
                    className="h-full bg-yellow-500 shrink-0"
                    style={{ width: `${collectedPct}%` }}
                  />
                )}
                {bluePct > 0 && (
                  <div
                    className="h-full bg-blue-500 shrink-0"
                    style={{ width: `${bluePct}%` }}
                  />
                )}
                {greenPct > 0 && (
                  <div
                    className="h-full bg-green-500 shrink-0"
                    style={{ width: `${greenPct}%` }}
                  />
                )}
              </div>
            </div>
          );
        })()}

        {perm.projects.canEdit && (
          <AppLink
            href={`/projects/${id}/edit`}
            className="inline-flex items-center gap-2 mt-3 text-sm text-tuvia-primary hover:underline"
          >
            <MapPin className="w-4 h-4" />
            Editar ubicación (clima)
          </AppLink>
        )}
      </div>

      {(perm.payroll.canCreate || perm.payroll.canEdit || perm.payroll.canDelete) && (
        <PayrollSection projectId={id} organizationId={organizationId} />
      )}

      {!permissionsReady ? (
        <CardContainer className="flex flex-wrap items-center gap-3">
          <div
            className="h-10 w-44 rounded-lg bg-slate-200 animate-pulse"
            aria-hidden
          />
          <div
            className="h-10 w-52 rounded-lg bg-slate-200 animate-pulse"
            aria-hidden
          />
          <span className="sr-only">Cargando permisos…</span>
        </CardContainer>
      ) : showSubcontracts ? (
        <div>
          <h2 className="text-lg font-semibold text-tuvia-dark mb-4">
            Subcontratos
          </h2>
          <CardContainer className="flex flex-wrap items-center gap-3">
            <AppLink
              href={`/projects/${id}/subcontracts`}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <DollarSign className="w-4 h-4" />
              Ver subcontratos
            </AppLink>
            {perm.subcontracts.canCreate && (
              <AppLink
                href={`/projects/${id}/subcontracts?new=1`}
                className="inline-flex items-center gap-2 rounded-lg bg-tuvia-primary text-white px-4 py-2.5 text-sm font-medium shadow-sm hover:bg-tuvia-primary/90"
              >
                <PlusCircle className="w-4 h-4" />
                Nuevo subcontrato
              </AppLink>
            )}
          </CardContainer>
        </div>
      ) : null}

      {perm.estimations.canView && (
        <div>
          <h2 className="text-lg font-semibold text-tuvia-dark mb-4">
            Estimaciones
          </h2>
          <CardContainer className="space-y-3">
            {estimations.length === 0 ? (
              <p className="text-sm text-tuvia-dark/60 py-4 text-center">
                No hay estimaciones registradas
              </p>
            ) : (
              <ul className="space-y-2">
                {estimations.map((est) => (
                  <li
                    key={est.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 px-4 rounded-lg bg-slate-50 border border-slate-100"
                  >
                    <div>
                      <p className="font-medium text-tuvia-dark">
                        {formatCurrency(est.amount)}
                      </p>
                      <p className="text-xs text-tuvia-dark/60">
                        {new Date(est.estimationDate).toLocaleDateString("es-MX", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                        {" · "}
                        <span
                          className={
                            est.isPaid
                              ? "text-green-600 font-medium"
                              : "text-amber-600"
                          }
                        >
                          {est.isPaid ? "Cobrada" : "Pendiente"}
                        </span>
                      </p>
                    </div>
                    {!est.isPaid && perm.estimations.canApprove && (
                      <button
                        type="button"
                        onClick={() => openMarkPaidModal(est)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-green-200 text-green-700 bg-green-50 hover:bg-green-100 text-sm font-medium transition-colors"
                      >
                        <CheckCircle className="w-4 h-4" />
                        Marcar como cobrada
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContainer>
        </div>
      )}

      {perm.financial.canView && summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <StatCard
            title="Presupuesto"
            value={formatCurrency(summary.budget)}
            icon={DollarSign}
            tooltip="Monto total del contrato de la obra. Incluye el presupuesto original más ampliaciones. Fórmula: Presupuesto = contrato original + ampliaciones"
          />
          <StatCard
            title="Materiales"
            value={formatCurrency(summary.materialsCost)}
            icon={Package}
            tooltip="Costo total de materiales comprados para la obra (pedidos facturados). Fórmula: Materiales = Σ (precio × cantidad) de cada pedido"
          />
          <StatCard
            title="Mano de obra"
            value={formatCurrency(summary.laborCost)}
            icon={Users}
            tooltip="Costo total pagado en nómina a los trabajadores de la obra. Fórmula: Mano de obra = Σ (sueldo × días trabajados) por cada trabajador"
          />
          <StatCard
            title="Subcontratos"
            value={formatCurrency(summary.subcontractsCost ?? 0)}
            icon={DollarSign}
          />
          <StatCard
            title="Otros"
            value={formatCurrency(summary.otherCosts)}
            icon={FileText}
          />
          <StatCard
            title="Lo que has gastado"
            value={formatCurrency(summary.totalCost)}
            icon={Calendar}
          />
          {(() => {
            const brk = summary.incomeBreakdown ?? { anticipo: 0, estimacion: 0 };
            const dineroDisponible = brk.anticipo + brk.estimacion;
            const ingresosReales = brk.estimacion;
            return (
              <>
                <StatCard
                  title="Dinero disponible"
                  value={formatCurrency(dineroDisponible)}
                  icon={DollarSign}
                />
                <StatCard
                  title="Ingresos reales"
                  value={formatCurrency(ingresosReales)}
                  icon={DollarSign}
                />
              </>
            );
          })()}
          <div
            className="rounded-lg bg-white p-6 shadow-sm cursor-help border-b border-dashed border-transparent hover:border-slate-300 transition-colors"
            title="Utilidad: lo que queda después de restar costos a los ingresos cobrados. Fórmula: Utilidad = Ingresos reales − Costos totales"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-tuvia-dark/60">Lo que te queda</p>
                <p
                  className={`mt-1 text-2xl font-semibold ${
                    Number(summary.profit ?? 0) > 0
                      ? "text-green-600"
                      : Number(summary.profit ?? 0) < 0
                        ? "text-red-600"
                        : "text-tuvia-dark"
                  }`}
                >
                  {formatCurrency(Number(summary.profit ?? 0))}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-tuvia-primary/10">
                <DollarSign className="w-5 h-5 text-tuvia-primary" />
              </div>
            </div>
          </div>
          <StatCard
            title="Margen estimado"
            value={formatCurrency(summary.marginEstimated)}
            icon={DollarSign}
          />
        </div>
      )}

      {perm.financial.canView && (
        <div>
          <h2 className="text-lg font-semibold text-tuvia-dark mb-4">
            Historial de costos
          </h2>
          <CardContainer className="p-4 sm:p-6">
            <p className="text-sm text-tuvia-dark/70 mb-4">
              Evolución semanal de costos registrados en el ledger (nómina, materiales,
              subcontratos). Cada barra es la suma de la semana que inicia en el lunes
              indicado.
            </p>
            {costHistoryLoading ? (
              <p className="text-sm text-tuvia-dark/60 py-12 text-center">Cargando gráfico…</p>
            ) : costHistory.length === 0 ? (
              <p className="text-sm text-tuvia-dark/60 py-12 text-center">
                Aún no hay movimientos de costo para esta obra.
              </p>
            ) : (
              <div className="w-full min-h-[320px]">
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart
                    data={costHistory.map((row) => ({
                      ...row,
                      weekLabel: new Date(`${row.week}T12:00:00.000Z`).toLocaleDateString(
                        "es-MX",
                        { month: "short", day: "numeric", year: "numeric" }
                      ),
                    }))}
                    margin={{ top: 8, right: 8, left: 8, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200" />
                    <XAxis
                      dataKey="weekLabel"
                      tick={{ fontSize: 11 }}
                      interval="preserveStartEnd"
                    />
                    <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(value) =>
                        formatCurrency(
                          value == null ? 0 : typeof value === "number" ? value : Number(value)
                        )
                      }
                      labelFormatter={(_, payload) =>
                        payload?.[0]?.payload?.week
                          ? `Semana desde ${payload[0].payload.week}`
                          : ""
                      }
                    />
                    <Legend
                      formatter={(value) =>
                        value === "payroll"
                          ? "Nómina"
                          : value === "materials"
                            ? "Materiales"
                            : value === "subcontracts"
                              ? "Subcontratos"
                              : value
                      }
                    />
                    <Bar
                      dataKey="payroll"
                      stackId="costs"
                      fill={COST_HISTORY_COLORS.payroll}
                      name="payroll"
                    />
                    <Bar
                      dataKey="materials"
                      stackId="costs"
                      fill={COST_HISTORY_COLORS.materials}
                      name="materials"
                    />
                    <Bar
                      dataKey="subcontracts"
                      stackId="costs"
                      fill={COST_HISTORY_COLORS.subcontracts}
                      name="subcontracts"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContainer>
        </div>
      )}

      <div>
        <h2 className="text-lg font-semibold text-tuvia-dark mb-4">
          Acciones
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          {navCards.map(({ href, label, icon: Icon }) => (
            <AppLink
              key={href}
              href={href.startsWith("/") ? href : `/projects/${id}/${href}`}
              className="block touch-manipulation"
            >
              <CardContainer className="hover:shadow-md active:scale-[0.98] transition-all cursor-pointer flex items-center gap-4 min-h-[72px] sm:min-h-[80px] p-5">
                <div className="p-4 rounded-xl bg-tuvia-primary/10 shrink-0">
                  <Icon className="w-8 h-8 sm:w-7 sm:h-7 text-tuvia-primary" />
                </div>
                <span className="font-medium text-tuvia-dark text-base sm:text-sm">
                  {label}
                </span>
              </CardContainer>
            </AppLink>
          ))}
        </div>
      </div>

      {markPaidModalOpen && markPaidEstimation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !markPaidSubmitting && setMarkPaidModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold text-tuvia-dark">
                Marcar como cobrada
              </h2>
              <button
                type="button"
                onClick={() => !markPaidSubmitting && setMarkPaidModalOpen(false)}
                className="p-2 rounded-lg hover:bg-slate-100 text-tuvia-dark/70"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-tuvia-dark/70 mb-4">
              Estimación del{" "}
              {new Date(markPaidEstimation.estimationDate).toLocaleDateString("es-MX", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}{" "}
              — {formatCurrency(markPaidEstimation.amount)} estimado
            </p>
            <form onSubmit={handleMarkPaid} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-tuvia-dark mb-1">
                  Monto real cobrado (MXN)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={markPaidAmount}
                  onChange={(e) => setMarkPaidAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm"
                  disabled={markPaidSubmitting}
                />
              </div>
              {markPaidError && (
                <p className="text-sm text-red-600">{markPaidError}</p>
              )}
              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setMarkPaidModalOpen(false)}
                  disabled={markPaidSubmitting}
                  className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={markPaidSubmitting}
                  className="px-4 py-2.5 rounded-lg bg-tuvia-primary text-white text-sm font-medium hover:bg-tuvia-primary/90 disabled:opacity-50"
                >
                  {markPaidSubmitting ? "Guardando…" : "Marcar cobrada"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {perm.financial.canApprove && incomeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !incomeSubmitting && setIncomeModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold text-tuvia-dark">Registrar ingreso</h2>
              <button
                type="button"
                onClick={() => !incomeSubmitting && setIncomeModalOpen(false)}
                className="p-2 rounded-lg hover:bg-slate-100 text-tuvia-dark/70"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRegisterIncome} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-tuvia-dark mb-1">Monto (MXN)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={incomeForm.amount}
                  onChange={(e) => setIncomeForm((p) => ({ ...p, amount: e.target.value }))}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm"
                  disabled={incomeSubmitting}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-tuvia-dark mb-1">Tipo</label>
                <select
                  value={incomeForm.subtype}
                  onChange={(e) => setIncomeForm((p) => ({ ...p, subtype: e.target.value as "anticipo" | "estimacion" }))}
                  className="w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm"
                  disabled={incomeSubmitting}
                >
                  <option value="anticipo">Anticipo</option>
                  <option value="estimacion">Estimación</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-tuvia-dark mb-1">Concepto</label>
                <input
                  type="text"
                  value={incomeForm.concept}
                  onChange={(e) => setIncomeForm((p) => ({ ...p, concept: e.target.value }))}
                  placeholder="Ej: Anticipo obra etapa 1"
                  className="w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm"
                  disabled={incomeSubmitting}
                />
              </div>
              {incomeError && (
                <p className="text-sm text-red-600">{incomeError}</p>
              )}
              {incomeSuccess && (
                <p className="text-sm text-green-600">Ingreso registrado correctamente.</p>
              )}
              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setIncomeModalOpen(false)}
                  disabled={incomeSubmitting}
                  className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={incomeSubmitting}
                  className="px-4 py-2.5 rounded-lg bg-tuvia-primary text-white text-sm font-medium hover:bg-tuvia-primary/90 disabled:opacity-50"
                >
                  {incomeSubmitting ? "Registrando…" : "Registrar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md mx-4 p-6">
            <h2 className="text-lg font-semibold text-tuvia-dark mb-2">
              Eliminar obra
            </h2>
            <p className="text-sm text-tuvia-dark/70 mb-6">
              ¿Estás seguro de que deseas eliminar &quot;{project.name}&quot;? Esta acción no se puede deshacer y se eliminarán todos los datos relacionados (pedidos, personal, asistencia, nómina, etc.).
            </p>
            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                disabled={deleting}
                className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteProject}
                disabled={deleting}
                className="px-4 py-2.5 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? "Eliminando…" : "Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
