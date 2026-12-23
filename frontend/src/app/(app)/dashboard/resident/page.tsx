"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { useAppRouter } from "@/hooks/useAppRouter";
import {
  Package,
  Users,
  ClipboardList,
  Upload,
  AlertTriangle,
  FileText,
  X,
  ChevronRight,
} from "lucide-react";
import { CardContainer } from "@/components/ui/CardContainer";
import { SecureStoragePdfLink } from "@/components/SecureStoragePdfLink";
import { apiClient, createIdempotencySlot } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { useProjectsListQuery } from "@/hooks/apiQueries";

type Project = { id: string; name: string };

type Order = {
  id: string;
  status: string;
  createdAt: string;
  items?: Array<{ materialName: string; quantity: number | string; unit: string }>;
};

type EstimationItem = {
  id: string;
  amount: number;
  estimationDate: string;
  pdfUrl: string | null;
};

type ResidentSummary = {
  project: {
    id: string;
    name: string;
    startDate: string | null;
    endDate: string | null;
    budgetAmount?: number;
  };
  /** La API solo envía estimaciones o montos del contrato a quien tiene permiso. */
  estimations?: {
    list: EstimationItem[];
    totalContractAmount?: number;
    totalEstimated: number;
    remainingToBill?: number;
  };
};

const DAILY_OPS = [
  { href: "workers", label: "Personal", icon: Users },
  { href: "attendance", label: "Asistencia", icon: ClipboardList },
  { href: "orders", label: "Pedidos", icon: Package },
];

function formatCurrency(value: number | string): string {
  const n = Number(value);
  if (isNaN(n)) return "—";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(n);
}

function formatDate(v: string | null | undefined): string {
  if (!v) return "—";
  const d = new Date(v);
  return isNaN(d.getTime())
    ? v
    : d.toLocaleDateString("es-MX", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

function statusLabel(status: string): string {
  switch (status) {
    case "pending":
      return "Pendiente";
    case "approved":
      return "Aprobado";
    case "purchased":
      return "Comprado";
    case "invoiced":
      return "Facturado";
    default:
      return status;
  }
}

export default function ResidentDashboardPage() {
  const router = useAppRouter();
  const { permissions: p, loading: permLoading } = usePermissions();
  const { organizationId } = useUserRole();
  const canUseResidentDashboard =
    p.estimations.canCreate ||
    p.attendance.canCreate ||
    p.attendance.canEdit ||
    p.workers.canView ||
    p.orders.canView;
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const { data: projectsRes, isPending: projectsLoading, isError: projectsListError } =
    useProjectsListQuery(organizationId);
  const projects: Project[] = (projectsRes?.projects as Project[] | undefined)?.map(
    (proj) => ({ id: proj.id, name: proj.name })
  ) ?? [];
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [summary, setSummary] = useState<ResidentSummary | null>(null);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadIdempotency] = useState(createIdempotencySlot);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadAmount, setUploadAmount] = useState("");
  const [uploadDate, setUploadDate] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  useEffect(() => {
    if (permLoading) return;
    if (!canUseResidentDashboard) {
      router.replace("/dashboard");
    }
  }, [permLoading, canUseResidentDashboard, router]);

  useEffect(() => {
    if (projectsListError) {
      setError("Error al cargar obras");
      setLoading(false);
      return;
    }
    if (projectsLoading) {
      setLoading(true);
      return;
    }
    setError(null);
    setLoading(false);
    if (projects.length > 0) {
      setSelectedProjectId((prev) => prev || projects[0].id);
    }
  }, [projects, projectsLoading, projectsListError]);

  const loadSummaryAndOrder = useCallback(async () => {
    if (!selectedProjectId || !organizationId) return;
    try {
      const [summaryRes, ordersRes] = await Promise.all([
        apiClient.get<ResidentSummary>(
          `/projects/${selectedProjectId}/resident-summary?skipWeather=1`,
          opts
        ),
        apiClient.get<{ orders: Order[] }>(
          `/projects/${selectedProjectId}/orders`,
          opts
        ),
      ]);
      setSummary(summaryRes);
      const orders = ordersRes.orders ?? [];
      setLastOrder(orders.length > 0 ? orders[0] : null);
    } catch {
      setSummary(null);
      setLastOrder(null);
    }
  }, [selectedProjectId, organizationId, opts]);

  useEffect(() => {
    loadSummaryAndOrder();
  }, [loadSummaryAndOrder]);

  const handleUploadEstimation = async () => {
    if (!selectedProjectId || !uploadAmount.trim() || !uploadDate.trim()) return;
    setUploading(true);
    setUploadError(null);
    try {
      let pdfBase64: string | undefined;
      if (uploadFile) {
        const buffer = await uploadFile.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = "";
        for (let i = 0; i < bytes.length; i++)
          binary += String.fromCharCode(bytes[i]);
        pdfBase64 = btoa(binary);
      }
      await apiClient.post(
        `/projects/${selectedProjectId}/estimations`,
        {
          amount: parseFloat(uploadAmount) || 0,
          estimationDate: uploadDate.trim(),
          pdfBase64,
        },
        { ...opts, idempotency: uploadIdempotency }
      );
      setShowUploadModal(false);
      setUploadAmount("");
      setUploadDate("");
      setUploadFile(null);
      await loadSummaryAndOrder();
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Error al subir");
    } finally {
      setUploading(false);
    }
  };

  if (permLoading) {
    return (
      <div className="max-w-2xl mx-auto p-4 sm:p-6">
        <p className="text-tuvia-dark/60 py-12 text-center">Cargando…</p>
      </div>
    );
  }

  if (!canUseResidentDashboard) return null;

  if (loading && projects.length === 0) {
    return (
      <div className="max-w-2xl mx-auto p-4 sm:p-6">
        <p className="text-tuvia-dark/60 py-12 text-center">Cargando…</p>
      </div>
    );
  }

  if (error && projects.length === 0) {
    return (
      <div className="max-w-2xl mx-auto p-4 sm:p-6">
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-red-700">
          {error}
        </div>
        <AppLink
          href="/projects"
          className="mt-4 inline-block text-sm text-tuvia-primary hover:underline"
        >
          Ver obras →
        </AppLink>
      </div>
    );
  }

  const estimations = summary?.estimations;
  const contractAmount = estimations?.totalContractAmount;
  const budgetRemaining =
    estimations && contractAmount != null ? contractAmount - estimations.totalEstimated : null;
  const isOverBudget = budgetRemaining != null && budgetRemaining < 0;
  const latestEstimation = estimations?.list[0] ?? null;

  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-6 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-semibold text-tuvia-dark">
          Dashboard Residente
        </h1>
        <p className="text-sm text-tuvia-dark/60 mt-0.5">
          Información operativa
        </p>
      </div>

      {projects.length > 1 && (
        <div>
          <label className="block text-sm font-medium text-tuvia-dark mb-2">
            Obra
          </label>
          <select
            value={selectedProjectId ?? ""}
            onChange={(e) => setSelectedProjectId(e.target.value || null)}
            className="w-full rounded-xl border border-slate-200 px-4 py-3 text-lg touch-manipulation"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {!summary && projects.length > 0 && selectedProjectId && (
        <p className="text-tuvia-dark/60 py-8 text-center">Cargando resumen…</p>
      )}

      {summary && (
        <div className="flex flex-col gap-6">
          {/* Red alert: over budget */}
          {isOverBudget && (
            <div className="flex items-center gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-red-800">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <div>
                <p className="font-semibold">Presupuesto excedido</p>
                <p className="text-sm mt-0.5">
                  Las estimaciones superan el contrato por{" "}
                  {formatCurrency(Math.abs(budgetRemaining ?? 0))}
                </p>
              </div>
            </div>
          )}

          {/* 3 tarjetas operativas: presupuesto, estimaciones cobradas, monto por ejecutar */}
          <div className="space-y-4">
            {projects.length > 1 && (
              <h2 className="text-lg font-semibold text-tuvia-dark">
                {summary.project.name}
              </h2>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
              {contractAmount != null && (
              <CardContainer className="p-6 sm:p-8 rounded-xl min-h-[120px] flex flex-col justify-center">
                <p className="text-sm font-medium text-tuvia-dark/60 mb-3">Presupuesto total</p>
                <p className="text-2xl sm:text-4xl font-bold text-tuvia-dark tabular-nums">
                  {formatCurrency(contractAmount)}
                </p>
              </CardContainer>
              )}
              {estimations && (
              <CardContainer className="p-6 sm:p-8 rounded-xl min-h-[120px] flex flex-col justify-center">
                <p className="text-sm font-medium text-tuvia-dark/60 mb-3">Estimaciones cobradas</p>
                <p className="text-2xl sm:text-4xl font-bold text-tuvia-dark tabular-nums">
                  {formatCurrency(estimations.totalEstimated)}
                </p>
              </CardContainer>
              )}
              {budgetRemaining != null && (
              <CardContainer className="p-6 sm:p-8 rounded-xl min-h-[120px] flex flex-col justify-center">
                <p className="text-sm font-medium text-tuvia-dark/60 mb-3">Monto por ejecutar</p>
                <p
                  className={`text-2xl sm:text-4xl font-bold tabular-nums ${
                    isOverBudget ? "text-red-600" : "text-tuvia-primary"
                  }`}
                >
                  {formatCurrency(budgetRemaining)}
                </p>
              </CardContainer>
              )}
            </div>
          </div>

          {/* Último pedido */}
          <CardContainer className="p-4 rounded-xl">
            <h2 className="text-base font-semibold text-tuvia-dark mb-3">Último pedido</h2>
            {lastOrder ? (
              <AppLink
                href={`/projects/${summary.project.id}/orders`}
                className="block p-3 rounded-lg border border-slate-100 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-tuvia-dark truncate">
                      {lastOrder.items?.[0]?.materialName ?? "Pedido"}
                    </p>
                    <p className="text-xs text-tuvia-dark/60 mt-0.5">
                      {formatDate(lastOrder.createdAt)} · {statusLabel(lastOrder.status)}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-tuvia-dark/40 shrink-0" />
                </div>
              </AppLink>
            ) : (
              <div className="flex items-center justify-between flex-wrap gap-2">
                <p className="text-sm text-tuvia-dark/60">Sin pedidos</p>
                <AppLink
                  href={`/projects/${summary.project.id}/orders`}
                  className="text-sm font-medium text-tuvia-primary hover:underline"
                >
                  Ver pedidos →
                </AppLink>
              </div>
            )}
          </CardContainer>

          {/* Última estimación */}
          <CardContainer className="p-4 rounded-xl">
            <h2 className="text-base font-semibold text-tuvia-dark mb-3">Última estimación</h2>
            {latestEstimation ? (
              <div className="flex items-center justify-between flex-wrap gap-2 p-3 rounded-lg bg-slate-50/50">
                <div>
                  <p className="text-sm font-medium text-tuvia-dark">
                    {formatDate(latestEstimation.estimationDate)} –{" "}
                    {formatCurrency(latestEstimation.amount)}
                  </p>
                  {latestEstimation.pdfUrl && (
                    <SecureStoragePdfLink
                      href={latestEstimation.pdfUrl}
                      organizationId={organizationId}
                      className="inline-flex items-center gap-1 text-tuvia-primary hover:underline text-xs mt-1"
                    >
                      <FileText className="w-3 h-3" /> PDF
                    </SecureStoragePdfLink>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-tuvia-dark/60">Sin estimaciones aún</p>
            )}
            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="mt-4 w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl border-2 border-dashed border-slate-200 text-tuvia-dark/60 hover:border-tuvia-primary/30 hover:text-tuvia-primary transition-colors text-sm touch-manipulation"
            >
              <Upload className="w-4 h-4" />
              Subir estimación
            </button>
          </CardContainer>

          {/* Daily ops */}
          <div className="flex flex-col gap-4">
            {DAILY_OPS.map(({ href, label, icon: Icon }) => (
              <AppLink
                key={href}
                href={`/projects/${summary.project.id}/${href}`}
                className="block touch-manipulation min-h-[56px] active:scale-[0.98] transition-transform"
              >
                <CardContainer className="flex items-center gap-4 p-4 rounded-xl min-h-[56px] hover:shadow-md">
                  <div className="p-4 rounded-xl bg-tuvia-primary/10 shrink-0">
                    <Icon className="w-8 h-8 text-tuvia-primary" />
                  </div>
                  <span className="text-lg font-semibold text-tuvia-dark">{label}</span>
                </CardContainer>
              </AppLink>
            ))}
          </div>
        </div>
      )}

      {projects.length === 0 && !loading && (
        <CardContainer className="p-4 rounded-xl text-center">
          <p className="text-tuvia-dark/60 mb-4">No tienes obras asignadas.</p>
          <AppLink href="/projects" className="text-tuvia-primary font-medium hover:underline">
            Ver obras →
          </AppLink>
        </CardContainer>
      )}

      {/* Upload modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Subir estimación</h3>
              <button
                type="button"
                onClick={() => {
                  if (!uploading) setShowUploadModal(false);
                }}
                className="p-2 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-tuvia-dark mb-1">
                  Monto
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={uploadAmount}
                  onChange={(e) => setUploadAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-tuvia-dark mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  value={uploadDate}
                  onChange={(e) => setUploadDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-tuvia-dark mb-1">
                  PDF (opcional)
                </label>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                  className="w-full text-sm text-tuvia-dark/70 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-tuvia-primary/10 file:text-tuvia-primary"
                />
                {uploadFile && (
                  <p className="text-xs text-tuvia-dark/60 mt-1">{uploadFile.name}</p>
                )}
              </div>
              {uploadError && (
                <p className="text-sm text-red-600">{uploadError}</p>
              )}
            </div>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                disabled={uploading}
                className="flex-1 py-3 rounded-xl border border-slate-200 text-tuvia-dark hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleUploadEstimation}
                disabled={
                  uploading || !uploadAmount.trim() || !uploadDate.trim()
                }
                className="flex-1 py-3 rounded-xl bg-tuvia-primary text-white hover:bg-tuvia-primary/90 disabled:opacity-50"
              >
                {uploading ? "Subiendo…" : "Subir"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
