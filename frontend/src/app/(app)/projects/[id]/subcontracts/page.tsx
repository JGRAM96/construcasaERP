"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import { useAppRouter } from "@/hooks/useAppRouter";
import { AppLink } from "@/components/ui/AppLink";
import {
  ArrowLeft,
  Plus,
  Trash2,
  DollarSign,
  ChevronDown,
  ChevronUp,
  FileText,
  ExternalLink,
} from "lucide-react";
import { apiClient, createIdempotencySlot } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { useUserRole, usePermissions } from "@/hooks/useUserRole";
import { CardContainer } from "@/components/ui/CardContainer";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { FormField } from "@/components/ui/FormField";
import { StatCard } from "@/components/ui/StatCard";
import { SecureStoragePdfLink } from "@/components/SecureStoragePdfLink";
import { openPendingTab } from "@/lib/storagePdfUrl";

type SubcontractPayment = {
  id: string;
  amount: number;
  type: string;
  date: string;
  receiptPdfPath?: string | null;
  createdAt: string;
};

type Subcontract = {
  id: string;
  projectId: string;
  name: string;
  totalAmount: number;
  paidAmount: number;
  status: string;
  createdAt: string;
  payments: SubcontractPayment[];
};

const STATUS_LABELS: Record<string, string> = {
  active: "Activo",
  completed: "Completado",
  cancelled: "Cancelado",
};

const PAYMENT_TYPE_LABELS: Record<string, string> = {
  anticipo: "Anticipo",
  avance: "Avance",
  finiquito: "Finiquito",
  partial: "Anticipo / avance",
  final: "Finiquito",
};

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(value);
}

function formatDate(s: string): string {
  if (!s) return "—";
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toLocaleDateString("es-MX", { dateStyle: "medium" });
}

export default function ProjectSubcontractsPage() {
  const params = useParams();
  const router = useAppRouter();
  const id = params.id as string;
  const { organizationId } = useUserRole();
  const {
    loading: roleLoading,
    permissionsReady,
    permissions: perm,
  } = usePermissions();
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);

  const [subcontracts, setSubcontracts] = useState<Subcontract[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteSubcontractId, setDeleteSubcontractId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [paymentModalSubcontractId, setPaymentModalSubcontractId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentType, setPaymentType] = useState<
    "anticipo" | "avance" | "finiquito"
  >("avance");
  const [paymentDate, setPaymentDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [createIdempotency] = useState(createIdempotencySlot);
  const [paymentIdempotency] = useState(createIdempotencySlot);
  const [deletePaymentId, setDeletePaymentId] = useState<string | null>(null);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);
  const [generatingReceiptKey, setGeneratingReceiptKey] = useState<string | null>(null);

  const loadSubcontracts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.get<{ subcontracts: Subcontract[] }>(
        `/projects/${id}/subcontracts`,
        opts
      );
      setSubcontracts(data.subcontracts ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar subcontratos");
    } finally {
      setLoading(false);
    }
  }, [id, opts]);

  useEffect(() => {
    if (!permissionsReady) return;
    if (!perm.subcontracts.canView) {
      setLoading(false);
      return;
    }
    void loadSubcontracts();
  }, [permissionsReady, perm.subcontracts.canView, loadSubcontracts]);

  useEffect(() => {
    if (typeof window === "undefined" || !permissionsReady) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") {
      if (perm.subcontracts.canCreate) setModalOpen(true);
      router.replace(`/projects/${id}/subcontracts`, { scroll: false });
    }
  }, [id, router, perm.subcontracts.canCreate, permissionsReady]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !totalAmount.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiClient.post(
        `/projects/${id}/subcontracts`,
        { name: name.trim(), totalAmount: parseFloat(totalAmount) || 0 },
        { ...opts, idempotency: createIdempotency }
      );
      setName("");
      setTotalAmount("");
      setModalOpen(false);
      await loadSubcontracts();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al crear subcontrato");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteSubcontractId) return;
    setDeletingId(deleteSubcontractId);
    setError(null);
    try {
      await apiClient.delete(`/subcontracts/${deleteSubcontractId}`, opts);
      setDeleteSubcontractId(null);
      setExpandedId(null);
      await loadSubcontracts();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al eliminar subcontrato");
    } finally {
      setDeletingId(null);
    }
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalSubcontractId || !paymentAmount.trim() || !paymentDate.trim())
      return;
    setPaymentSubmitting(true);
    setError(null);
    try {
      await apiClient.post(
        `/subcontracts/${paymentModalSubcontractId}/payments`,
        {
          amount: parseFloat(paymentAmount) || 0,
          type: paymentType,
          date: paymentDate,
        },
        { ...opts, idempotency: paymentIdempotency }
      );
      setPaymentAmount("");
      setPaymentType("avance");
      setPaymentDate(new Date().toISOString().slice(0, 10));
      setPaymentModalSubcontractId(null);
      await loadSubcontracts();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al agregar pago");
    } finally {
      setPaymentSubmitting(false);
    }
  };

  const handleGenerateReceipt = async (
    subcontractId: string,
    paymentId: string
  ) => {
    const key = `${subcontractId}-${paymentId}`;
    setGeneratingReceiptKey(key);
    setError(null);
    // Dentro del clic: en iPhone una pestaña abierta después de un await se bloquea.
    const tab = openPendingTab();
    try {
      const res = await apiClient.raw(
        `/subcontracts/${subcontractId}/payments/${paymentId}/receipt`,
        { method: "POST" },
        opts
      );
      if (!res.ok) {
        let msg = `Error ${res.status}`;
        try {
          const j = (await res.json()) as { message?: string };
          msg = j.message ?? msg;
        } catch {
          /* ignore */
        }
        throw new Error(msg);
      }
      const blob = await res.blob();
      if (blob.type !== "application/pdf") {
        throw new Error("La respuesta no es un PDF válido");
      }
      const url = window.URL.createObjectURL(blob);
      tab.show(url);
      setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
      await loadSubcontracts();
    } catch (e) {
      tab.close();
      setError(
        e instanceof Error ? e.message : "Error al generar el recibo"
      );
    } finally {
      setGeneratingReceiptKey(null);
    }
  };

  const handleDeletePayment = async () => {
    if (!deletePaymentId) return;
    setDeletingPaymentId(deletePaymentId);
    setError(null);
    try {
      const subcontract = subcontracts.find((s) =>
        s.payments.some((p) => p.id === deletePaymentId)
      );
      if (subcontract) {
        await apiClient.delete(
          `/subcontracts/${subcontract.id}/payments/${deletePaymentId}`,
          opts
        );
      }
      setDeletePaymentId(null);
      await loadSubcontracts();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al eliminar pago");
    } finally {
      setDeletingPaymentId(null);
    }
  };

  if (roleLoading || !permissionsReady) {
    return (
      <div className="max-w-4xl mx-auto">
        <p className="text-tuvia-dark/60">Cargando…</p>
      </div>
    );
  }

  if (!perm.subcontracts.canView) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <AppLink
          href={`/projects/${id}`}
          className="inline-flex items-center gap-2 text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al proyecto
        </AppLink>
        <CardContainer className="py-12 text-center text-tuvia-dark/70">
          <p>No tienes permiso para ver los subcontratos de esta obra.</p>
        </CardContainer>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto">
        <p className="text-tuvia-dark/60">Cargando subcontratos…</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <AppLink
          href={`/projects/${id}`}
          className="inline-flex items-center gap-2 text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al proyecto
        </AppLink>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold text-tuvia-dark">
          Subcontratos
        </h1>
        {perm.subcontracts.canCreate && (
          <PrimaryButton onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" />
            Nuevo subcontrato
          </PrimaryButton>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Resumen: Total contratado, Pagado, Pendiente */}
      {subcontracts.length > 0 && (() => {
        const totalContratado = subcontracts.reduce((s, sc) => s + sc.totalAmount, 0);
        const totalPagado = subcontracts.reduce((s, sc) => s + sc.paidAmount, 0);
        const totalPendiente = totalContratado - totalPagado;
        return (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              title="Total contratado"
              value={formatCurrency(totalContratado)}
              icon={DollarSign}
            />
            <StatCard
              title="Pagado"
              value={formatCurrency(totalPagado)}
              icon={DollarSign}
            />
            <StatCard
              title="Pendiente"
              value={formatCurrency(totalPendiente)}
              icon={DollarSign}
            />
          </div>
        );
      })()}

      {subcontracts.length === 0 ? (
        <CardContainer className="py-12 text-center text-tuvia-dark/70">
          <DollarSign className="w-12 h-12 mx-auto mb-3 opacity-50" />
          <p>No hay subcontratos. Crea uno para comenzar.</p>
        </CardContainer>
      ) : (
        <div className="space-y-3">
          {subcontracts.map((sc) => {
            const isExpanded = expandedId === sc.id;
            const pending = sc.totalAmount - sc.paidAmount;
            return (
              <CardContainer key={sc.id} className="overflow-hidden">
                <div
                  className="flex flex-wrap items-center justify-between gap-3 cursor-pointer p-4"
                  onClick={() =>
                    setExpandedId(isExpanded ? null : sc.id)
                  }
                >
                  <div className="flex items-center gap-3">
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5 text-tuvia-dark/60" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-tuvia-dark/60" />
                    )}
                    <div>
                      <p className="font-medium text-tuvia-dark">{sc.name}</p>
                      <p className="text-sm text-tuvia-dark/60">
                        Total contratado: {formatCurrency(sc.totalAmount)} · Pagado:{" "}
                        {formatCurrency(sc.paidAmount)} · Pendiente:{" "}
                        {formatCurrency(pending)} · {STATUS_LABELS[sc.status] ?? sc.status}
                      </p>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200 bg-slate-50/50 p-4 space-y-4">
                    {(perm.subcontracts.canApprove || perm.subcontracts.canDelete) && (
                      <div className="flex flex-wrap items-center gap-2">
                        {perm.subcontracts.canApprove && (
                          <PrimaryButton
                            className="text-sm py-2 px-3"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPaymentModalSubcontractId(sc.id);
                              setPaymentAmount("");
                              setPaymentDate(new Date().toISOString().slice(0, 10));
                            }}
                          >
                            <Plus className="w-4 h-4" />
                            Agregar pago
                          </PrimaryButton>
                        )}
                        {perm.subcontracts.canDelete && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (
                                confirm(
                                  `¿Eliminar el subcontrato "${sc.name}" y todos sus pagos?`
                                )
                              ) {
                                setDeleteSubcontractId(sc.id);
                              }
                            }}
                            disabled={deletingId === sc.id}
                            className="inline-flex items-center gap-2 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
                            Eliminar subcontrato
                          </button>
                        )}
                      </div>
                    )}

                    {sc.payments.length > 0 ? (
                      <div>
                        <p className="text-sm font-medium text-tuvia-dark mb-2">
                          Pagos
                        </p>
                        <ul className="space-y-2">
                          {sc.payments.map((p) => (
                            <li
                              key={p.id}
                              className="flex flex-wrap items-center justify-between gap-2 py-2 px-3 bg-white rounded-lg border border-slate-200"
                            >
                              <div className="min-w-0 flex-1">
                                <span className="font-medium">
                                  {formatCurrency(p.amount)}
                                </span>
                                <span className="text-slate-500 ml-2">
                                  {PAYMENT_TYPE_LABELS[p.type] ?? p.type} ·{" "}
                                  {formatDate(p.date)}
                                </span>
                                {p.receiptPdfPath && (
                                  <SecureStoragePdfLink
                                    href={p.receiptPdfPath}
                                    organizationId={organizationId}
                                    className="ml-2 inline-flex items-center gap-0.5 text-xs text-tuvia-primary hover:underline"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    PDF archivado
                                  </SecureStoragePdfLink>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {perm.subcontracts.canApprove && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleGenerateReceipt(sc.id, p.id);
                                      }}
                                      disabled={
                                        generatingReceiptKey === `${sc.id}-${p.id}`
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-slate-200 bg-white text-tuvia-dark hover:bg-slate-50 disabled:opacity-50"
                                      title="Genera PDF y lo guarda en la nube"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      {generatingReceiptKey === `${sc.id}-${p.id}`
                                        ? "Generando…"
                                        : "Generar recibo"}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (confirm("¿Eliminar este pago?")) {
                                          setDeletePaymentId(p.id);
                                        }
                                      }}
                                      disabled={deletingPaymentId === p.id}
                                      className="text-red-600 hover:bg-red-50 p-1 rounded disabled:opacity-50"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="text-sm text-tuvia-dark/60">
                        Sin pagos registrados
                      </p>
                    )}
                  </div>
                )}
              </CardContainer>
            );
          })}
        </div>
      )}

      {/* Modal: Crear subcontrato */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div
            className="bg-white rounded-lg shadow-lg w-full max-w-md mx-4 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-tuvia-dark mb-4">
              Nuevo subcontrato
            </h2>
            <form onSubmit={handleCreate} className="space-y-4">
              {error && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
              )}
              <FormField label="Nombre" required>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Instalación eléctrica"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  autoFocus
                />
              </FormField>
              <FormField label="Monto total (MXN)" required>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </FormField>
              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setName("");
                    setTotalAmount("");
                  }}
                  className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <PrimaryButton type="submit" disabled={submitting}>
                  {submitting ? "Creando…" : "Crear"}
                </PrimaryButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Agregar pago */}
      {paymentModalSubcontractId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div
            className="bg-white rounded-lg shadow-lg w-full max-w-md mx-4 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold text-tuvia-dark mb-4">
              Agregar pago
            </h2>
            <form onSubmit={handleAddPayment} className="space-y-4">
              {error && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
              )}
              <FormField label="Monto (MXN)" required>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  autoFocus
                />
              </FormField>
              <FormField label="Tipo" required>
                <select
                  value={paymentType}
                  onChange={(e) =>
                    setPaymentType(
                      e.target.value as "anticipo" | "avance" | "finiquito"
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="anticipo">Anticipo</option>
                  <option value="avance">Avance</option>
                  <option value="finiquito">Finiquito</option>
                </select>
              </FormField>
              <FormField label="Fecha" required>
                <input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </FormField>
              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setPaymentModalSubcontractId(null);
                    setPaymentAmount("");
                  }}
                  className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <PrimaryButton type="submit" disabled={paymentSubmitting}>
                  {paymentSubmitting ? "Agregando…" : "Agregar"}
                </PrimaryButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirmar eliminar subcontrato */}
      {deleteSubcontractId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md mx-4 p-6">
            <h2 className="text-lg font-semibold text-tuvia-dark mb-2">
              Eliminar subcontrato
            </h2>
            <p className="text-sm text-tuvia-dark/70 mb-6">
              ¿Estás seguro? Se eliminarán todos los pagos asociados.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => setDeleteSubcontractId(null)}
                disabled={!!deletingId}
                className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={!!deletingId}
                className="px-4 py-2.5 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-50"
              >
                {deletingId ? "Eliminando…" : "Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirmar eliminar pago */}
      {deletePaymentId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md mx-4 p-6">
            <h2 className="text-lg font-semibold text-tuvia-dark mb-2">
              Eliminar pago
            </h2>
            <p className="text-sm text-tuvia-dark/70 mb-6">
              ¿Estás seguro de eliminar este pago?
            </p>
            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => setDeletePaymentId(null)}
                disabled={!!deletingPaymentId}
                className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeletePayment}
                disabled={!!deletingPaymentId}
                className="px-4 py-2.5 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-50"
              >
                {deletingPaymentId ? "Eliminando…" : "Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
