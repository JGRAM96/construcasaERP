"use client";

import { useEffect, useState, useRef, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AppLink } from "@/components/ui/AppLink";
import { useParams } from "next/navigation";
import { useAppRouter } from "@/hooks/useAppRouter";
import {
  ArrowLeft,
  FileText,
  Pencil,
  FolderOpen,
  X,
  Loader2,
  Sparkles,
  History,
  User,
  Upload,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { useUserRole, usePermissions } from "@/hooks/useUserRole";
import { queryKeys, useWorkerProfileQuery } from "@/hooks/apiQueries";
import { WorkerDocumentsModal } from "@/components/WorkerDocumentsModal";
import { SecureStoragePdfLink } from "@/components/SecureStoragePdfLink";

/** Historial `WorkerContract` (API GET /workers/:id/contracts) */
type WorkerContractHistoryItem = {
  id: string;
  workerId: string;
  projectId: string;
  projectName: string;
  templateId: string | null;
  templateName: string | null;
  pdfUrl: string | null;
  signedFileUrl?: string | null;
  createdAt: string;
};

type WorkerDocumentItem = { type: string; url: string | null };

type WorkerProfile = {
  id: string;
  name: string;
  position: string;
  weeklySalary?: number | string;
  rfc?: string | null;
  curp?: string | null;
  nss?: string | null;
  ineUrl?: string | null;
  taxCertificateUrl?: string | null;
  photoUrl?: string | null;
  active: boolean;
  createdAt: string;
  documents?: WorkerDocumentItem[];
  assignments?: Array<{
    projectId: string;
    assignedAt: string;
    project: { id: string; name: string; clientName: string };
  }>;
};

type OrgContractTemplate = {
  id: string;
  name: string;
};

export default function WorkerProfilePage() {
  const queryClient = useQueryClient();
  const params = useParams();
  const router = useAppRouter();
  const { organizationId } = useUserRole();
  const { permissions: p, loading: permissionsLoading } = usePermissions();
  const canViewContracts = p.contracts.canView;
  /** Sueldo, CURP, RFC, NSS y documentos: la API no los envía sin este permiso. */
  const canViewPrivate = p.worker_documents.canView;
  const canEditPrivate = canViewPrivate && p.worker_documents.canEdit;
  const id = typeof params.id === "string" ? params.id : "";
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const {
    data: profileBundle,
    isPending: profileLoading,
    isError: profileErrorFlag,
    error: profileError,
    refetch: refetchProfile,
  } = useWorkerProfileQuery<WorkerProfile, WorkerContractHistoryItem>(
    organizationId,
    id || null,
    { enabled: id.length > 0 && !permissionsLoading, includeContracts: canViewContracts }
  );
  const worker = profileBundle?.profile ?? null;
  const workerContractHistory = profileBundle?.workerContracts ?? [];
  const [activeTab, setActiveTab] = useState<"profile" | "contracts">("profile");
  const [error, setError] = useState<string | null>(null);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const canEditWorker = p.workers.canEdit;
  const canCreateContracts = p.contracts.canCreate;

  const [orgTemplates, setOrgTemplates] = useState<OrgContractTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [generateProjectId, setGenerateProjectId] = useState("");
  const [generatingContract, setGeneratingContract] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const signedFileInputRef = useRef<HTMLInputElement>(null);
  const [signedUploadTargetId, setSignedUploadTargetId] = useState<string | null>(null);
  const [uploadingSignedForId, setUploadingSignedForId] = useState<string | null>(null);
  const [signedUploadError, setSignedUploadError] = useState<string | null>(null);

  const load = async () => {
    if (!id) return;
    setError(null);
    const res = await refetchProfile();
    if (res.error) {
      const err = res.error as Error & { status?: number };
      if (err.status === 404) {
        router.push("/workers");
        return;
      }
      setError(
        res.error instanceof Error ? res.error.message : "Error al cargar"
      );
    }
  };

  useEffect(() => {
    if (!id) {
      router.push("/workers");
    }
  }, [id, router]);

  useEffect(() => {
    if (!profileErrorFlag || !profileError) return;
    const err = profileError as Error & { status?: number };
    if (err.status === 404) {
      router.push("/workers");
    } else {
      setError(
        profileError instanceof Error
          ? profileError.message
          : "Error al cargar"
      );
    }
  }, [profileErrorFlag, profileError, router]);

  useEffect(() => {
    if (!organizationId || !canCreateContracts) {
      setOrgTemplates([]);
      return;
    }
    const templateOpts = getApiOptions(organizationId);
    let cancelled = false;
    (async () => {
      setLoadingTemplates(true);
      try {
        const data = await apiClient.get<{ templates: OrgContractTemplate[] }>(
          "/contracts/templates?type=contract",
          templateOpts
        );
        if (!cancelled) setOrgTemplates(data.templates ?? []);
      } catch {
        if (!cancelled) setOrgTemplates([]);
      } finally {
        if (!cancelled) setLoadingTemplates(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, canCreateContracts]);

  /** Obra por defecto para generar: primera asignación del trabajador */
  useEffect(() => {
    if (!worker?.assignments?.length) {
      setGenerateProjectId("");
      return;
    }
    setGenerateProjectId((prev) => {
      const valid = worker.assignments!.some((a) => a.projectId === prev);
      if (valid) return prev;
      return worker.assignments![0].projectId;
    });
  }, [worker?.id, worker?.assignments]);

  const handleSave = async (data: {
    name: string;
    position: string;
    weeklySalary?: string;
    nss?: string;
    rfc?: string;
    curp?: string;
  }) => {
    if (!id) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await apiClient.patch<WorkerProfile>(
        `/workers/${id}`,
        {
          name: data.name.trim(),
          position: data.position.trim(),
          ...(canEditPrivate && {
            weeklySalary: parseFloat(data.weeklySalary ?? "") || 0,
            nss: data.nss?.trim() || null,
            rfc: data.rfc?.trim() || null,
            curp: data.curp?.trim() || null,
          }),
        },
        opts
      );
      if (organizationId) {
        queryClient.setQueryData(
          queryKeys.workers(organizationId),
          (old) => {
            if (!old || typeof old !== "object" || !("workers" in old)) {
              return old;
            }
            const list = (old as { workers: WorkerProfile[] }).workers;
            return {
              workers: list.map((w) =>
                w.id === id
                  ? {
                      ...w,
                      name: updated.name,
                      position: updated.position,
                      weeklySalary: updated.weeklySalary,
                    }
                  : w
              ),
            };
          }
        );
      }
      await refetchProfile();
      setEditOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        resolve(result.includes(",") ? result.split(",")[1]! : result);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const openSignedFilePicker = (contractId: string) => {
    setSignedUploadTargetId(contractId);
    setSignedUploadError(null);
    signedFileInputRef.current?.click();
  };

  const handleSignedFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const contractId = signedUploadTargetId;
    e.target.value = "";
    setSignedUploadTargetId(null);
    if (!file || !contractId || !id) return;
    if (file.size > 10 * 1024 * 1024) {
      setSignedUploadError("El archivo no debe superar 10 MB");
      return;
    }
    if (!/\.(pdf|jpg|jpeg|png|gif|webp)$/i.test(file.name)) {
      setSignedUploadError("Use PDF o imagen (JPG, PNG, GIF, WebP).");
      return;
    }
    setUploadingSignedForId(contractId);
    setSignedUploadError(null);
    try {
      const fileBase64 = await fileToBase64(file);
      await apiClient.post(
        `/workers/${id}/contracts/${contractId}/signed`,
        { fileBase64 },
        opts
      );
      await load();
    } catch (err) {
      setSignedUploadError(err instanceof Error ? err.message : "Error al subir");
    } finally {
      setUploadingSignedForId(null);
    }
  };

  const handleGenerateFromTemplate = async () => {
    if (!id || !selectedTemplateId || !generateProjectId) return;
    setGenError(null);
    setGeneratingContract(true);
    try {
      await apiClient.post(
        "/contracts/generate-from-template",
        {
          templateId: selectedTemplateId,
          workerId: id,
          projectId: generateProjectId,
        },
        opts
      );
      await load();
      setSelectedTemplateId("");
    } catch (e) {
      const err = e as Error & {
        body?: { missing?: string[]; message?: string };
      };
      const missing = err.body?.missing;
      if (missing && missing.length > 0) {
        setGenError(
          `Faltan datos para variables: ${missing.join(", ")}. Revisa la plantilla o los datos del trabajador/obra.`
        );
      } else {
        setGenError(err.message || "No se pudo generar el contrato");
      }
    } finally {
      setGeneratingContract(false);
    }
  };

  const formatMoney = (n: number | string) =>
    new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: "MXN",
    }).format(Number(n));

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <AppLink
        href="/workers"
        className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a personal
      </AppLink>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {profileLoading && !worker ? (
        <p className="text-tuvia-dark/60 py-8 text-center">Cargando…</p>
      ) : worker ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-xl font-semibold text-tuvia-dark">
              {worker.name}
            </h1>
            {canEditWorker && activeTab === "profile" && (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-tuvia-primary text-white text-sm font-medium hover:bg-tuvia-primary/90"
              >
                <Pencil className="w-4 h-4" />
                Editar
              </button>
            )}
          </div>

          <div
            className="flex gap-1 border-b border-slate-200"
            role="tablist"
            aria-label="Secciones del trabajador"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "profile"}
              onClick={() => setActiveTab("profile")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                activeTab === "profile"
                  ? "border-tuvia-primary text-tuvia-primary"
                  : "border-transparent text-tuvia-dark/60 hover:text-tuvia-dark"
              }`}
            >
              <User className="w-4 h-4 shrink-0" />
              Ficha
            </button>
            {canViewContracts && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "contracts"}
              onClick={() => setActiveTab("contracts")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                activeTab === "contracts"
                  ? "border-tuvia-primary text-tuvia-primary"
                  : "border-transparent text-tuvia-dark/60 hover:text-tuvia-dark"
              }`}
            >
              <History className="w-4 h-4 shrink-0" />
              Contratos
              {workerContractHistory.length > 0 && (
                <span className="rounded-full bg-slate-200 text-tuvia-dark/80 px-2 py-0.5 text-xs font-semibold">
                  {workerContractHistory.length}
                </span>
              )}
            </button>
            )}
          </div>

          {activeTab === "profile" && (
            <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
              <div>
                <span className="text-sm text-tuvia-dark/60 block">Nombre</span>
                <span className="font-medium">{worker.name}</span>
              </div>
              <div>
                <span className="text-sm text-tuvia-dark/60 block">Puesto</span>
                <span className="font-medium">{worker.position}</span>
              </div>
              {canViewPrivate && (
                <>
              <div>
                <span className="text-sm text-tuvia-dark/60 block">Salario semanal</span>
                <span>{formatMoney(worker.weeklySalary ?? 0)}</span>
              </div>
              <div>
                <span className="text-sm text-tuvia-dark/60 block">NSS</span>
                <span>{worker.nss || "—"}</span>
              </div>
                </>
              )}
              {worker.rfc && (
                <div>
                  <span className="text-sm text-tuvia-dark/60 block">RFC</span>
                  <span>{worker.rfc}</span>
                </div>
              )}
              {worker.curp && (
                <div>
                  <span className="text-sm text-tuvia-dark/60 block">CURP</span>
                  <span>{worker.curp}</span>
                </div>
              )}

              {canViewPrivate && (
              <div>
                <span className="text-sm text-tuvia-dark/60 block mb-2">Documentos</span>
                <button
                  type="button"
                  onClick={() => setDocumentsOpen(true)}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-tuvia-dark text-sm hover:bg-slate-100"
                >
                  <FolderOpen className="w-4 h-4" />
                  Ver documentos
                </button>
              </div>
              )}

              {worker.assignments && worker.assignments.length > 0 && (
                <div>
                  <span className="text-sm text-tuvia-dark/60 block mb-2">Proyectos asignados</span>
                  <ul className="space-y-1">
                    {worker.assignments.map((a) => (
                      <li key={a.projectId}>
                        <AppLink
                          href={`/projects/${a.projectId}`}
                          className="text-tuvia-primary hover:underline"
                        >
                          {a.project.name} — {a.project.clientName}
                        </AppLink>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {canViewContracts && activeTab === "contracts" && (
            <div className="space-y-6">
              {canCreateContracts && (
                <div className="rounded-lg border border-dashed border-tuvia-primary/30 bg-tuvia-primary/5 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-tuvia-dark">
                    <Sparkles className="w-5 h-5 text-tuvia-primary shrink-0" />
                    <span className="font-medium">Generar contrato desde plantilla</span>
                  </div>
                  <p className="text-xs text-tuvia-dark/70">
                    Elige una plantilla de la organización y la obra en la que está asignado
                    este trabajador. Se crea el PDF y se registra en el historial.
                  </p>
                  {!worker.assignments || worker.assignments.length === 0 ? (
                    <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      Asigna primero al trabajador a una obra para poder generar un contrato con
                      datos reales.
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="flex flex-col gap-1 text-sm">
                          <span className="text-tuvia-dark/80">Plantilla</span>
                          <select
                            value={selectedTemplateId}
                            onChange={(e) => setSelectedTemplateId(e.target.value)}
                            disabled={loadingTemplates || orgTemplates.length === 0}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-tuvia-dark focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30 disabled:opacity-50"
                          >
                            <option value="">
                              {loadingTemplates
                                ? "Cargando plantillas…"
                                : orgTemplates.length === 0
                                  ? "— Sin plantillas (configuración → contratos) —"
                                  : "— Selecciona plantilla —"}
                            </option>
                            {orgTemplates.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-1 text-sm">
                          <span className="text-tuvia-dark/80">Obra</span>
                          <select
                            value={generateProjectId}
                            onChange={(e) => setGenerateProjectId(e.target.value)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-tuvia-dark focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30"
                          >
                            {worker.assignments.map((a) => (
                              <option key={a.projectId} value={a.projectId}>
                                {a.project.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                      {genError && (
                        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                          {genError}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleGenerateFromTemplate()}
                        disabled={
                          generatingContract ||
                          !selectedTemplateId ||
                          !generateProjectId ||
                          orgTemplates.length === 0
                        }
                        className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 rounded-lg bg-tuvia-primary text-white text-sm font-medium hover:bg-tuvia-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {generatingContract ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
                        ) : (
                          <FileText className="w-4 h-4" aria-hidden />
                        )}
                        {generatingContract ? "Generando…" : "Generar contrato"}
                      </button>
                    </>
                  )}
                </div>
              )}

              <input
                ref={signedFileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.gif,.webp,application/pdf,image/*"
                className="hidden"
                aria-hidden
                onChange={(ev) => void handleSignedFileSelected(ev)}
              />

              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/80">
                  <h2 className="text-sm font-semibold text-tuvia-dark">
                    Documentos / Contratos
                  </h2>
                  <p className="text-xs text-tuvia-dark/60 mt-0.5">
                    Contrato generado y copia firmada (PDF o imagen) por registro de obra.
                  </p>
                </div>
                {signedUploadError && (
                  <div className="mx-4 mt-3 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                    {signedUploadError}
                  </div>
                )}
                {workerContractHistory.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left min-w-[640px]">
                      <thead>
                        <tr className="border-b border-slate-100 text-tuvia-dark/70 text-xs uppercase tracking-wide">
                          <th className="px-4 py-2 font-medium">Fecha</th>
                          <th className="px-4 py-2 font-medium">Obra</th>
                          <th className="px-4 py-2 font-medium">Plantilla</th>
                          <th className="px-4 py-2 font-medium">Generado</th>
                          <th className="px-4 py-2 font-medium">Firmado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {workerContractHistory.map((row) => (
                          <tr
                            key={row.id}
                            className="border-b border-slate-50 last:border-0 hover:bg-slate-50/50"
                          >
                            <td className="px-4 py-3 text-tuvia-dark whitespace-nowrap align-top">
                              {new Date(row.createdAt).toLocaleString("es-MX", {
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </td>
                            <td className="px-4 py-3 text-tuvia-dark max-w-[160px] align-top">
                              <span className="line-clamp-2">{row.projectName}</span>
                            </td>
                            <td className="px-4 py-3 text-tuvia-dark/90 max-w-[140px] align-top">
                              {row.templateName ?? (
                                <span className="text-tuvia-dark/50 italic">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 align-top">
                              {row.pdfUrl ? (
                                <SecureStoragePdfLink
                                  href={row.pdfUrl}
                                  organizationId={organizationId}
                                  className="inline-flex items-center gap-1.5 text-sm font-medium text-tuvia-primary hover:underline"
                                >
                                  Ver contrato
                                </SecureStoragePdfLink>
                              ) : (
                                <span className="text-tuvia-dark/45 text-sm">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 align-top">
                              <div className="flex flex-col gap-2 items-start">
                                {row.signedFileUrl ? (
                                  <SecureStoragePdfLink
                                    href={row.signedFileUrl}
                                    organizationId={organizationId}
                                    className="inline-flex items-center gap-1.5 text-sm font-medium text-tuvia-primary hover:underline"
                                  >
                                    Ver contrato
                                  </SecureStoragePdfLink>
                                ) : (
                                  <span className="text-tuvia-dark/45 text-sm">Sin archivo</span>
                                )}
                                {canEditPrivate && (
                                  <button
                                    type="button"
                                    onClick={() => openSignedFilePicker(row.id)}
                                    disabled={uploadingSignedForId === row.id}
                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-tuvia-dark/80 border border-slate-200 rounded-lg px-2 py-1 hover:bg-slate-50 disabled:opacity-50"
                                  >
                                    {uploadingSignedForId === row.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                    ) : (
                                      <Upload className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                    {row.signedFileUrl ? "Reemplazar" : "Subir firmado"}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="px-4 py-8 text-center text-sm text-tuvia-dark/50">
                    Aún no hay contratos en el historial.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="text-tuvia-dark/60 py-8 text-center">
          Trabajador no encontrado.
        </p>
      )}

      {documentsOpen && worker && (
        <WorkerDocumentsModal
          workerName={worker.name}
          documents={worker.documents ?? []}
          workerId={worker.id}
          organizationId={organizationId}
          onDocumentUploaded={load}
          canUpload={canEditPrivate}
          onClose={() => setDocumentsOpen(false)}
        />
      )}

      {editOpen && worker && (
        <EditWorkerModal
          worker={worker}
          formatMoney={formatMoney}
          onSave={handleSave}
          onClose={() => setEditOpen(false)}
          saving={saving}
          canEditWorkers={canEditWorker}
          canEditPrivate={canEditPrivate}
        />
      )}
    </div>
  );
}

function EditWorkerModal({
  worker,
  formatMoney,
  onSave,
  onClose,
  saving,
  canEditWorkers,
  canEditPrivate,
}: {
  worker: WorkerProfile;
  formatMoney: (n: number | string) => string;
  onSave: (data: {
    name: string;
    position: string;
    weeklySalary: string;
    nss?: string;
    rfc?: string;
    curp?: string;
  }) => Promise<void>;
  onClose: () => void;
  saving: boolean;
  canEditWorkers: boolean;
  canEditPrivate: boolean;
}) {
  const [name, setName] = useState(worker.name);
  const [position, setPosition] = useState(worker.position);
  const [weeklySalary, setWeeklySalary] = useState(String(worker.weeklySalary ?? 0));
  const [nss, setNss] = useState(worker.nss ?? "");
  const [rfc, setRfc] = useState(worker.rfc ?? "");
  const [curp, setCurp] = useState(worker.curp ?? "");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditWorkers) return;
    onSave({
      name,
      position,
      weeklySalary,
      nss: nss || undefined,
      rfc: rfc || undefined,
      curp: curp || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="rounded-xl border border-slate-200 bg-white shadow-lg w-full max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-tuvia-light px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-semibold text-tuvia-dark">Editar trabajador</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-tuvia-dark/60 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="text-sm font-medium text-tuvia-dark block mb-1">Nombre</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-tuvia-dark"
              required
            />
          </div>
          <div>
            <label className="text-sm font-medium text-tuvia-dark block mb-1">Puesto</label>
            <input
              type="text"
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-tuvia-dark"
              required
            />
          </div>
          {canEditPrivate && (
            <>
          <div>
            <label className="text-sm font-medium text-tuvia-dark block mb-1">Salario semanal</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={weeklySalary}
              onChange={(e) => setWeeklySalary(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-tuvia-dark"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-tuvia-dark block mb-1">NSS</label>
            <input
              type="text"
              value={nss}
              onChange={(e) => setNss(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-tuvia-dark"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-tuvia-dark block mb-1">RFC</label>
            <input
              type="text"
              value={rfc}
              onChange={(e) => setRfc(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-tuvia-dark"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-tuvia-dark block mb-1">CURP</label>
            <input
              type="text"
              value={curp}
              onChange={(e) => setCurp(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-tuvia-dark"
            />
          </div>
            </>
          )}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 rounded-lg border border-slate-200 text-tuvia-dark hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 px-4 py-2 rounded-lg bg-tuvia-primary text-white font-medium hover:bg-tuvia-primary/90 disabled:opacity-50"
            >
              {saving ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
