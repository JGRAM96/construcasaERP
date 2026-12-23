"use client";

import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { AppLink } from "@/components/ui/AppLink";
import { ArrowLeft, UserPlus, User, UserMinus, UserPlus as AssignIcon, Trash2, X, FileText, FileCheck } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { CardContainer } from "@/components/ui/CardContainer";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { FormField } from "@/components/ui/FormField";

const DEBOUNCE_MS = 600;

type WorkerDocument = {
  type: string;
  url: string | null;
  textValue?: string | null;
};

type Worker = {
  id: string;
  name: string;
  position: string;
  weeklySalary?: number | string;
  nss?: string | null;
  documents?: WorkerDocument[];
};

type AvailableWorker = Pick<Worker, "id" | "name" | "position" | "weeklySalary">;

const DOC_TYPES = [
  { key: "rfc", label: "RFC" },
  { key: "curp", label: "CURP" },
  { key: "nss", label: "NSS" },
] as const;

export default function ProjectWorkersPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = params.id as string;
  const { organizationId } = useUserRole();
  const { permissions: p, loading: roleLoading } = usePermissions();
  const canMutateWorkers =
    p.workers.canCreate || p.workers.canEdit || p.workers.canDelete;
  /** Sueldo, NSS y documentos: la API no los envía sin este permiso. */
  const canViewPrivate = p.worker_documents.canView;
  const canEditPrivate = canViewPrivate && p.worker_documents.canEdit;
  const canAccessWorkers = p.workers.canView || canMutateWorkers;
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    position: "",
    weeklySalary: "",
  });
  const [availableWorkers, setAvailableWorkers] = useState<AvailableWorker[]>([]);
  const [assignWorkerId, setAssignWorkerId] = useState("");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [workerToDelete, setWorkerToDelete] = useState<Worker | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [gridEdits, setGridEdits] = useState<Record<string, { name: string; position: string; weeklySalary: string; nss: string }>>({});
  const [dirtyCells, setDirtyCells] = useState<Record<string, Set<string>>>({});
  const [savingWorkerId, setSavingWorkerId] = useState<string | null>(null);
  const saveTimeoutRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const getWorkerNss = (w: Worker) =>
    w.nss ?? w.documents?.find((d) => d.type === "nss")?.textValue ?? "";

  const getDoc = (w: Worker, key: string) =>
    w.documents?.find((d) => d.type === key);

  const loadWorkers = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiClient.get<{ workers: Worker[] }>(`/projects/${id}/workers`, opts);
        setWorkers(data.workers ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al cargar");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [id, opts]
  );

  const loadAvailableWorkers = useCallback(async () => {
    try {
      const data = await apiClient.get<{ workers: AvailableWorker[] }>(`/projects/${id}/workers/available`, opts);
      setAvailableWorkers(data.workers ?? []);
      setAssignWorkerId("");
    } catch {
      setAvailableWorkers([]);
    }
  }, [id, opts]);

  useEffect(() => {
    void loadWorkers();
  }, [loadWorkers]);

  useEffect(() => {
    if (searchParams.get("add") === "1" && canMutateWorkers) {
      setFormOpen(true);
    }
  }, [searchParams, canMutateWorkers]);

  useEffect(() => {
    return () => {
      Object.values(saveTimeoutRef.current).forEach(clearTimeout);
      saveTimeoutRef.current = {};
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const newWorker = await apiClient.post<Worker>(
        `/projects/${id}/workers`,
        {
          name: formData.name.trim(),
          position: formData.position.trim(),
          weeklySalary: formData.weeklySalary ? parseFloat(formData.weeklySalary) : 0,
        },
        opts
      );
      setWorkers((prev) => [newWorker, ...prev]);
      setFormData({ name: "", position: "", weeklySalary: "" });
      setFormOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al agregar trabajador");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignWorkerId) return;
    setSubmitting(true);
    setError(null);
    try {
      const newWorker = await apiClient.post<Worker>(`/projects/${id}/workers/${assignWorkerId}`, undefined, opts);
      setWorkers((prev) => [newWorker, ...prev]);
      setAssignOpen(false);
      setAvailableWorkers((prev) => prev.filter((w) => w.id !== assignWorkerId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al asignar trabajador");
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnassign = async (worker: Worker) => {
    if (!confirm(`¿Desasignar a ${worker.name} de este proyecto?`)) return;
    setError(null);
    try {
      await apiClient.delete(`/projects/${id}/workers/${worker.id}`, opts);
      setWorkers((prev) => prev.filter((w) => w.id !== worker.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al desasignar");
    }
  };

  const openDeleteModal = (worker: Worker) => {
    setWorkerToDelete(worker);
    setDeleteModalOpen(true);
    setError(null);
  };

  const handleDeleteWorker = async () => {
    if (!workerToDelete) return;
    setDeleting(true);
    setError(null);
    try {
      await apiClient.delete(`/workers/${workerToDelete.id}`, opts);
      setWorkers((prev) => prev.filter((w) => w.id !== workerToDelete.id));
      setDeleteModalOpen(false);
      setWorkerToDelete(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al eliminar trabajador");
    } finally {
      setDeleting(false);
    }
  };

  const saveWorkerField = useCallback(
    async (workerId: string, field: "name" | "position" | "weeklySalary" | "nss", value: string | number) => {
      const payload: Record<string, unknown> = { [field]: value };
      if (field === "weeklySalary") payload.weeklySalary = typeof value === "string" ? parseFloat(value) || 0 : value;
      setSavingWorkerId(workerId);
      setError(null);
      try {
        const updated = await apiClient.patch<Worker>(`/workers/${workerId}`, payload, opts);
        setWorkers((prev) => prev.map((w) => (w.id === workerId ? { ...w, ...updated } : w)));
        setDirtyCells((prev) => {
          const next = { ...prev };
          const set = new Set(next[workerId] ?? []);
          set.delete(field);
          if (set.size === 0) delete next[workerId];
          else next[workerId] = set;
          return next;
        });
        setGridEdits((prev) => {
          const next = { ...prev };
          const e = next[workerId];
          if (e) {
            const n = { ...e };
            delete n[field];
            if (Object.keys(n).length === 0) delete next[workerId];
            else next[workerId] = n;
          }
          return next;
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al guardar");
      } finally {
        setSavingWorkerId(null);
      }
    },
    [opts]
  );

  const scheduleSave = useCallback(
    (workerId: string, field: "name" | "position" | "weeklySalary" | "nss", value: string | number) => {
      if (saveTimeoutRef.current[`${workerId}-${field}`]) {
        clearTimeout(saveTimeoutRef.current[`${workerId}-${field}`]);
      }
      setDirtyCells((prev) => ({
        ...prev,
        [workerId]: new Set([...(prev[workerId] ?? []), field]),
      }));
      saveTimeoutRef.current[`${workerId}-${field}`] = setTimeout(() => {
        saveWorkerField(workerId, field, value);
        delete saveTimeoutRef.current[`${workerId}-${field}`];
      }, DEBOUNCE_MS);
    },
    [saveWorkerField]
  );

  const getCellValue = (w: Worker, field: "name" | "position" | "weeklySalary" | "nss") => {
    const edit = gridEdits[w.id]?.[field];
    if (edit !== undefined) return edit;
    if (field === "nss") return getWorkerNss(w);
    if (field === "weeklySalary") return String(w.weeklySalary ?? "");
    return (w as Record<string, unknown>)[field] as string ?? "";
  };

  const handleGridChange = (w: Worker, field: "name" | "position" | "weeklySalary" | "nss", value: string) => {
    setGridEdits((prev) => ({
      ...prev,
      [w.id]: { ...(prev[w.id] ?? { name: w.name, position: w.position, weeklySalary: String(w.weeklySalary ?? ""), nss: getWorkerNss(w) }), [field]: value },
    }));
    scheduleSave(w.id, field, field === "weeklySalary" ? (parseFloat(value) || 0) : value);
  };

  const docsCount = (w: Worker) =>
    DOC_TYPES.filter((d) => getDoc(w, d.key)?.textValue || getDoc(w, d.key)?.url).length;

  const openAssignModal = () => {
    loadAvailableWorkers();
    setAssignOpen(true);
  };

  const formatMoney = (n: number | string) =>
    new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: "MXN",
    }).format(Number(n));

  if (!roleLoading && !canAccessWorkers) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <AppLink href={`/projects/${id}`} className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark">
          <ArrowLeft className="w-4 h-4" />
          Volver al proyecto
        </AppLink>
        <CardContainer>
          <p className="text-tuvia-dark/60 text-center py-8">No tienes permiso para acceder a esta sección.</p>
        </CardContainer>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <AppLink href={`/projects/${id}`} className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark">
        <ArrowLeft className="w-4 h-4" />
        Volver al proyecto
      </AppLink>

      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-tuvia-dark">Personal</h1>
        {canMutateWorkers && (
          <div className="flex gap-2">
            <PrimaryButton onClick={openAssignModal}>
              <AssignIcon className="w-4 h-4" />
              Asignar existente
            </PrimaryButton>
            <PrimaryButton onClick={() => setFormOpen(true)}>
              <UserPlus className="w-4 h-4" />
              Agregar trabajador
            </PrimaryButton>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>
      )}

      <CardContainer className="overflow-x-auto">
        {loading ? (
          <p className="text-tuvia-dark/60 py-8 text-center">Cargando…</p>
        ) : workers.length === 0 ? (
          <p className="text-tuvia-dark/60 py-8 text-center">
            No hay trabajadores. Agrega uno o asigna uno existente.
          </p>
        ) : (
          <table className="w-full min-w-[700px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80">
                <th className="text-left py-3 px-3 text-xs font-semibold text-tuvia-dark/80 uppercase tracking-wider">Nombre</th>
                <th className="text-left py-3 px-3 text-xs font-semibold text-tuvia-dark/80 uppercase tracking-wider">Puesto</th>
                {canViewPrivate && (
                  <>
                <th className="text-left py-3 px-3 text-xs font-semibold text-tuvia-dark/80 uppercase tracking-wider">Salario</th>
                <th className="text-left py-3 px-3 text-xs font-semibold text-tuvia-dark/80 uppercase tracking-wider">NSS</th>
                <th className="text-left py-3 px-3 text-xs font-semibold text-tuvia-dark/80 uppercase tracking-wider">Documentos</th>
                  </>
                )}
                {p.contracts.canView && (
                <th className="text-left py-3 px-3 text-xs font-semibold text-tuvia-dark/80 uppercase tracking-wider">Contratos</th>
                )}
                {canMutateWorkers && <th className="text-right py-3 px-3 text-xs font-semibold text-tuvia-dark/80 uppercase tracking-wider min-w-[180px]">Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {workers.map((w) => {
                const isDirty = (f: string) => dirtyCells[w.id]?.has(f);
                const isSaving = savingWorkerId === w.id;
                return (
                  <tr key={w.id} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={getCellValue(w, "name")}
                        onChange={(e) => handleGridChange(w, "name", e.target.value)}
                        disabled={!canMutateWorkers}
                        className={`w-full min-w-[120px] rounded border px-2 py-1.5 text-sm bg-transparent ${
                          isDirty("name") ? "border-amber-400 bg-amber-50/50" : "border-transparent hover:border-slate-200"
                        } ${!canMutateWorkers ? "cursor-default" : ""}`}
                        placeholder="Nombre"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={getCellValue(w, "position")}
                        onChange={(e) => handleGridChange(w, "position", e.target.value)}
                        disabled={!canMutateWorkers}
                        className={`w-full min-w-[100px] rounded border px-2 py-1.5 text-sm bg-transparent ${
                          isDirty("position") ? "border-amber-400 bg-amber-50/50" : "border-transparent hover:border-slate-200"
                        } ${!canMutateWorkers ? "cursor-default" : ""}`}
                        placeholder="Puesto"
                      />
                    </td>
                    {canViewPrivate && (
                      <>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={getCellValue(w, "weeklySalary")}
                        onChange={(e) => handleGridChange(w, "weeklySalary", e.target.value)}
                        disabled={!canEditPrivate}
                        className={`w-full min-w-[90px] rounded border px-2 py-1.5 text-sm bg-transparent ${
                          isDirty("weeklySalary") ? "border-amber-400 bg-amber-50/50" : "border-transparent hover:border-slate-200"
                        } ${!canEditPrivate ? "cursor-default" : ""}`}
                        placeholder="0"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        value={getCellValue(w, "nss")}
                        onChange={(e) => handleGridChange(w, "nss", e.target.value)}
                        disabled={!canEditPrivate}
                        className={`w-full min-w-[100px] rounded border px-2 py-1.5 text-sm bg-transparent ${
                          isDirty("nss") ? "border-amber-400 bg-amber-50/50" : "border-transparent hover:border-slate-200"
                        } ${!canEditPrivate ? "cursor-default" : ""}`}
                        placeholder="NSS"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <span className="inline-flex items-center gap-1 text-sm" title={`${docsCount(w)} de ${DOC_TYPES.length} documentos`}>
                        {docsCount(w) === DOC_TYPES.length ? (
                          <FileCheck className="w-4 h-4 text-green-600" />
                        ) : (
                          <FileText className="w-4 h-4 text-slate-400" />
                        )}
                        <span className="text-tuvia-dark/70">{docsCount(w)}/{DOC_TYPES.length}</span>
                      </span>
                    </td>
                      </>
                    )}
                    {p.contracts.canView && (
                    <td className="py-2 px-3">
                      <AppLink href={`/workers/${w.id}`} className="text-tuvia-primary hover:underline text-sm font-medium">
                        Ver contratos
                      </AppLink>
                    </td>
                    )}
                    {canMutateWorkers && (
                      <td className="py-2 px-3 text-right">
                        <div className="flex justify-end items-center gap-2 flex-wrap">
                          {isSaving && <span className="text-xs text-amber-600">Guardando…</span>}
                          <AppLink href={`/workers/${w.id}`} className="p-1.5 rounded hover:bg-slate-100 text-slate-600 inline-flex" title="Ver perfil">
                            <User className="w-4 h-4" />
                          </AppLink>
                          <button type="button" onClick={() => handleUnassign(w)} className="p-1.5 rounded hover:bg-slate-100 text-slate-600 inline-flex" title="Desasignar">
                            <UserMinus className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => openDeleteModal(w)} className="p-1.5 rounded hover:bg-red-100 text-red-600 inline-flex items-center gap-1" title="Eliminar trabajador">
                            <Trash2 className="w-4 h-4" />
                            <span className="text-xs font-medium">Eliminar</span>
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </CardContainer>

      {/* Create worker modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md mx-4 p-6">
            <h2 className="text-lg font-semibold text-tuvia-dark mb-6">Agregar trabajador</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <FormField label="Nombre" required>
                <input type="text" value={formData.name} onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </FormField>
              <FormField label="Puesto" required>
                <input type="text" value={formData.position} onChange={(e) => setFormData((p) => ({ ...p, position: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </FormField>
              <FormField label="Sueldo semanal" required>
                <input type="number" step="0.01" min="0" value={formData.weeklySalary} onChange={(e) => setFormData((p) => ({ ...p, weeklySalary: e.target.value }))} placeholder="Sueldo semanal" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              </FormField>
              <div className="flex gap-3 pt-2">
                <PrimaryButton type="submit" disabled={submitting}>{submitting ? "Guardando…" : "Agregar"}</PrimaryButton>
                <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50">Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign worker modal */}
      {assignOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md mx-4 p-6">
            <h2 className="text-lg font-semibold text-tuvia-dark mb-6">Asignar trabajador al proyecto</h2>
            <form onSubmit={handleAssign} className="space-y-4">
              <FormField label="Trabajador">
                <select
                  value={assignWorkerId}
                  onChange={(e) => setAssignWorkerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Seleccionar…</option>
                  {availableWorkers.map((w) => (
                    <option key={w.id} value={w.id}>{w.name} – {w.position}
                      {w.weeklySalary != null && ` (${formatMoney(w.weeklySalary)})`}</option>
                  ))}
                </select>
                {availableWorkers.length === 0 && <p className="text-xs text-slate-500 mt-1">No hay trabajadores disponibles para asignar.</p>}
              </FormField>
              <div className="flex gap-3 pt-2">
                <PrimaryButton type="submit" disabled={submitting || !assignWorkerId}>{submitting ? "Asignando…" : "Asignar"}</PrimaryButton>
                <button type="button" onClick={() => setAssignOpen(false)} className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50">Cancelar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete worker confirmation modal */}
      {deleteModalOpen && workerToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md mx-4 p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold text-tuvia-dark">Eliminar trabajador</h2>
              <button
                type="button"
                onClick={() => !deleting && (setDeleteModalOpen(false), setWorkerToDelete(null))}
                className="p-2 rounded-lg hover:bg-slate-100 text-tuvia-dark/70"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-tuvia-dark/80 mb-6">
              ¿Estás seguro de que deseas eliminar a <strong>{workerToDelete.name}</strong>? Esta acción no se puede deshacer. Se eliminarán sus asignaciones, documentos, asistencia y registros de nómina asociados.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => { setDeleteModalOpen(false); setWorkerToDelete(null); }}
                disabled={deleting}
                className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteWorker}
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
