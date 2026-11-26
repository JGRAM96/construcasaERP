"use client";

import { useEffect, useState, useMemo } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { useAppRouter } from "@/hooks/useAppRouter";
import { ArrowLeft, RefreshCw, Lock } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { CardContainer } from "@/components/ui/CardContainer";
import {
  PAYROLL_UPDATE_FROM_PROJECT_CONFIRM,
  PAYROLL_UPDATE_FROM_PROJECT_LEGEND,
} from "@/lib/payrollConstants";

type Payroll = {
  id: string;
  projectId?: string;
  weekStart: string;
  weekEnd: string;
  totalAmount: number | string;
  status?: string;
  createdAt: string;
  project?: { id: string; name: string };
};

function toDateKey(v: string | Date): string {
  if (typeof v === "string") return v.slice(0, 10);
  return new Date(v).toISOString().slice(0, 10);
}

function formatMoney(n: number | string) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(Number(n));
}

export default function PayrollHistoryPage() {
  const router = useAppRouter();
  const { organizationId } = useUserRole();
  const { permissions: p, loading: roleLoading } = usePermissions();
  const canOperatePayroll =
    p.payroll.canCreate || p.payroll.canEdit || p.payroll.canDelete;
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const [payrolls, setPayrolls] = useState<Payroll[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingPayrollId, setUpdatingPayrollId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await apiClient.get<{ payrolls: Payroll[] }>("/payroll", opts);
        setPayrolls(data.payrolls ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al cargar");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [opts]);

  const handleReplace = async (payrollId: string, projectId: string) => {
    if (!confirm(PAYROLL_UPDATE_FROM_PROJECT_CONFIRM)) return;
    setUpdatingPayrollId(payrollId);
    setError(null);
    try {
      const res = await apiClient.post<Payroll & { payrollId?: string }>(
        `/projects/${projectId}/payroll/replace`,
        { payrollId },
        opts
      );
      const newId = (res.id ?? res.payrollId) as string;
      setPayrolls((prev) =>
        prev.map((p) => (p.id === payrollId ? { ...p, ...res, id: newId } : p))
      );
      router.push(`/payroll/${newId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al actualizar la nómina");
    } finally {
      setUpdatingPayrollId(null);
    }
  };

  const handleClose = async (payrollId: string) => {
    if (!confirm("¿Cerrar esta nómina? No podrás editarla después.")) return;
    setError(null);
    try {
      const updated = await apiClient.post<Payroll>(
        `/payroll/${payrollId}/close`,
        {},
        opts
      );
      setPayrolls((prev) =>
        prev.map((p) => (p.id === payrollId ? { ...p, ...updated } : p))
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cerrar");
    }
  };

  if (!roleLoading && !canOperatePayroll) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <AppLink
          href="/payroll"
          className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver
        </AppLink>
        <CardContainer>
          <p className="text-tuvia-dark/60 text-center py-8">
            No tienes permiso para ver nóminas.
          </p>
        </CardContainer>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <AppLink
        href="/payroll"
        className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a nómina
      </AppLink>

      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-xl font-semibold text-tuvia-dark">Nóminas generadas</h1>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      <CardContainer>
        {loading ? (
          <p className="text-tuvia-dark/60 py-8 text-center">Cargando…</p>
        ) : payrolls.length === 0 ? (
          <p className="text-tuvia-dark/60 py-8 text-center">
            No hay nóminas. Genera una desde la página principal.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left">
                  <th className="py-3 px-4 font-medium text-tuvia-dark">Week</th>
                  <th className="py-3 px-4 font-medium text-tuvia-dark">Project</th>
                  <th className="py-3 px-4 font-medium text-tuvia-dark">Status</th>
                  <th className="py-3 px-4 font-medium text-tuvia-dark">Total</th>
                  {canOperatePayroll && (
                    <th className="py-3 px-4 font-medium text-tuvia-dark text-right">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {payrolls.map((p) => {
                  const ws = toDateKey(p.weekStart);
                  const we = toDateKey(p.weekEnd);
                  const isClosed = p.status === "closed";
                  const statusLabel = isClosed ? "Cerrada" : "Borrador";
                  return (
                    <tr
                      key={p.id}
                      className="border-b border-slate-100 last:border-0 transition-colors hover:bg-slate-50 cursor-pointer"
                      onClick={() => router.push(`/payroll/${p.id}`)}
                    >
                      <td className="py-3 px-4 text-tuvia-dark">
                        {ws} — {we}
                      </td>
                      <td className="py-3 px-4 text-tuvia-dark">
                        {p.project?.name ?? "—"}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs px-2 py-0.5 rounded ${
                            isClosed
                              ? "bg-slate-200 text-slate-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-semibold text-tuvia-dark">
                        {formatMoney(p.totalAmount)}
                      </td>
                      {canOperatePayroll && (
                        <td
                          className="py-3 px-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1">
                            <AppLink
                              href={`/payroll/${p.id}`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                            >
                              {isClosed ? "Ver" : "Editar nómina"}
                            </AppLink>
                            {!isClosed && p.projectId && (
                              <>
                                <div className="flex flex-col items-end gap-1 max-w-[200px]">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleReplace(p.id, p.projectId!)
                                    }
                                    disabled={updatingPayrollId !== null}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/90 px-2.5 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap"
                                  >
                                    <RefreshCw
                                      className={`w-3.5 h-3.5 shrink-0 ${updatingPayrollId === p.id ? "animate-spin" : ""}`}
                                      aria-hidden
                                    />
                                    {updatingPayrollId === p.id
                                      ? "Actualizando…"
                                      : "Actualizar"}
                                  </button>
                                  <p className="text-[10px] leading-snug text-slate-600 text-right">
                                    {PAYROLL_UPDATE_FROM_PROJECT_LEGEND}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleClose(p.id)}
                                  className="p-1.5 rounded hover:bg-slate-200 text-slate-600"
                                  title="Cerrar"
                                >
                                  <Lock className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContainer>
    </div>
  );
}
