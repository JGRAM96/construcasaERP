"use client";

import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { X, FileSignature } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { useUserRole } from "@/hooks/useUserRole";
import { PrimaryButton } from "@/components/ui/PrimaryButton";

const CONTRACT_TYPES = [
  { type: "default" as const, value: "laboral_indefinido", label: "Laboral indefinido" },
  { type: "default" as const, value: "laboral_capacitacion", label: "Laboral capacitación" },
  { type: "default" as const, value: "laboral_determinado", label: "Laboral determinado" },
  { type: "default" as const, value: "laboral_prueba", label: "Laboral prueba" },
  { type: "default" as const, value: "laboral_temporada", label: "Laboral temporada" },
  { type: "default" as const, value: "laboral_obra", label: "Laboral obra" },
];

type ContractType = (typeof CONTRACT_TYPES)[number]["value"];

type CustomTemplate = {
  id: string;
  name: string;
  variables: string[];
  version?: number;
  createdAt: string;
};

type Overrides = {
  puesto: string;
  salario: string;
  fecha_inicio: string;
  fecha_termino: string;
  duracion_prueba: string;
  duracion_capacitacion: string;
  ciudad_contrato: string;
};

export type WorkerForContract = {
  workerId: string;
  workerName: string;
  position: string;
  weeklySalary: number;
  /** true si ya hay PDF de contrato para este trabajador en la obra (nómina) */
  hasExistingContract?: boolean;
};

export type ContractSavedPayload = {
  blob: Blob;
  filename: string;
  /** URL pública en Supabase tras guardar; null si el servidor no la envió o es respuesta ZIP */
  pdfPath: string | null;
  /** true cuando el cuerpo es un ZIP (varios contratos); no usar visor PDF */
  isZipResponse: boolean;
  /** Aviso si faltaron variables en la plantilla (contrato generado con marcadores) */
  warningMessage?: string;
};

type Props = {
  payrollId: string;
  workers: WorkerForContract[];
  weekStart: string;
  projectName: string;
  onClose: () => void;
  /** Contrato generado y persistido en backend; incluye URL pública cuando aplica */
  onContractSaved: (payload: ContractSavedPayload) => void;
};

const emptyOverrides = (): Overrides => ({
  puesto: "",
  salario: "",
  fecha_inicio: "",
  fecha_termino: "",
  duracion_prueba: "",
  duracion_capacitacion: "",
  ciudad_contrato: "",
});

function needsFechaTermino(contractType: ContractType): boolean {
  return contractType === "laboral_determinado" || contractType === "laboral_temporada";
}

function needsDuracionPrueba(contractType: ContractType): boolean {
  return contractType === "laboral_prueba";
}

function needsDuracionCapacitacion(contractType: ContractType): boolean {
  return contractType === "laboral_capacitacion";
}

export function ContractGenerationModal({
  payrollId,
  workers,
  weekStart,
  projectName,
  onClose,
  onContractSaved,
}: Props) {
  const { organizationId } = useUserRole();
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);

  const defaultFechaInicio = weekStart.slice(0, 10);

  const [selectedValue, setSelectedValue] = useState<string>("laboral_indefinido");
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>([]);
  const [overridesByWorker, setOverridesByWorker] = useState<Record<string, Overrides>>(() => {
    const initial: Record<string, Overrides> = {};
    for (const w of workers) {
      initial[w.workerId] = {
        puesto: w.position || "",
        salario: String(w.weeklySalary ?? 0),
        fecha_inicio: defaultFechaInicio,
        fecha_termino: "",
        duracion_prueba: "30 días",
        duracion_capacitacion: "3 meses",
        ciudad_contrato: "",
      };
    }
    return initial;
  });
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showReplaceWarning, setShowReplaceWarning] = useState(false);
  const generatingRef = useRef(false);

  useEffect(() => {
    if (!organizationId) return;
    apiClient
      .get<{ templates: CustomTemplate[] }>(
        "/contracts/templates?type=contract",
        opts
      )
      .then((data) => setCustomTemplates(data.templates ?? []))
      .catch(() => setCustomTemplates([]));
  }, [organizationId, opts]);

  const updateWorkerOverride = useCallback(
    (workerId: string, field: keyof Overrides, value: string) => {
      setOverridesByWorker((prev) => ({
        ...prev,
        [workerId]: {
          ...(prev[workerId] ?? emptyOverrides()),
          [field]: value,
        },
      }));
    },
    []
  );

  const getOverrides = useCallback(
    (workerId: string): Overrides => {
      return overridesByWorker[workerId] ?? emptyOverrides();
    },
    [overridesByWorker]
  );

  const isCustomTemplate = selectedValue.startsWith("custom:");
  const templateId = isCustomTemplate ? selectedValue.slice(7) : undefined;
  const contractTypeForUi = isCustomTemplate ? "laboral_indefinido" : (selectedValue as ContractType);

  const executeGenerate = async () => {
    if (generatingRef.current) return;
    generatingRef.current = true;
    setGenerating(true);
    setError(null);
    try {
      const workersPayload = workers.map((w) => {
        const ov = getOverrides(w.workerId);
        const overrides: Record<string, string> = {};
        if (ov.puesto) overrides.puesto = ov.puesto;
        if (ov.salario) overrides.salario = ov.salario;
        if (ov.fecha_inicio) overrides.fecha_inicio = ov.fecha_inicio;
        if (ov.fecha_termino) overrides.fecha_termino = ov.fecha_termino;
        if (ov.duracion_prueba) overrides.duracion_prueba = ov.duracion_prueba;
        if (ov.duracion_capacitacion) overrides.duracion_capacitacion = ov.duracion_capacitacion;
        if (ov.ciudad_contrato) overrides.ciudad_contrato = ov.ciudad_contrato;

        return {
          workerId: w.workerId,
          ...(templateId ? {} : { contractType: selectedValue }),
          overrides,
        };
      });

      const body = templateId
        ? { payrollId, templateId, workers: workersPayload }
        : { payrollId, contractType: selectedValue, workers: workersPayload };

      const bulkPath =
        workers.length > 1 ? "/contracts/bulk?zip=true" : "/contracts/bulk";
      const res = await apiClient.raw(
        bulkPath,
        {
          method: "POST",
          body: JSON.stringify(body),
        },
        opts
      );

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const e = err as { message?: string; error?: string; missing?: string[] };
        const msg =
          e.message ||
          e.error ||
          (Array.isArray(e.missing) && e.missing.length > 0
            ? `Faltan variables en la plantilla: ${e.missing.join(", ")}`
            : null) ||
          `Error ${res.status}`;
        throw new Error(msg);
      }

      const warnB64 = res.headers.get("X-Contract-Warnings")?.trim();
      let warningMessage: string | undefined;
      if (warnB64 && typeof atob !== "undefined") {
        try {
          const parsed = JSON.parse(atob(warnB64)) as {
            warnings?: { missingVariables?: string[] };
          };
          const missing = parsed.warnings?.missingVariables;
          if (missing && missing.length > 0) {
            warningMessage =
              "El contrato se generó, pero faltaron datos para algunas variables de la plantilla. Revisa el PDF; los huecos aparecen como líneas en blanco.";
            if (missing.length <= 10) {
              warningMessage += ` Variables: ${missing.join(", ")}.`;
            }
          }
        } catch {
          /* ignore */
        }
      }

      const blob = await res.blob();
      const headerCt = (res.headers.get("Content-Type") ?? "").toLowerCase();
      const blobCt = (blob.type ?? "").toLowerCase();
      const isZipResponse =
        headerCt.includes("application/zip") ||
        headerCt.includes("application/x-zip-compressed") ||
        blobCt.includes("zip");

      const pdfPathRaw =
        res.headers.get("X-Pdf-Url")?.trim() ||
        res.headers.get("X-Pdf-Path")?.trim() ||
        null;
      const pdfPath = isZipResponse ? null : pdfPathRaw;

      const filename = isZipResponse
        ? `contratos-laborales-${Date.now()}.zip`
        : `contratos-laborales-${Date.now()}.pdf`;

      onContractSaved({ blob, filename, pdfPath, isZipResponse, warningMessage });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al generar contratos");
    } finally {
      generatingRef.current = false;
      setGenerating(false);
    }
  };

  const workersWithExistingContract = workers.filter((w) => w.hasExistingContract);
  const replaceContractMessage =
    workersWithExistingContract.length <= 1
      ? "Este trabajador ya tiene un contrato. Se reemplazará el anterior."
      : "Varios trabajadores ya tienen contrato. Se reemplazará el anterior.";

  const onGenerateClick = () => {
    if (generating || generatingRef.current) return;
    if (workers.some((w) => w.hasExistingContract)) {
      setShowReplaceWarning(true);
      return;
    }
    void executeGenerate();
  };

  const confirmReplaceAndGenerate = () => {
    setShowReplaceWarning(false);
    void executeGenerate();
  };

  const showFechaTermino = isCustomTemplate || needsFechaTermino(contractTypeForUi);
  const showDuracionPrueba = isCustomTemplate || needsDuracionPrueba(contractTypeForUi);
  const showDuracionCapacitacion = isCustomTemplate || needsDuracionCapacitacion(contractTypeForUi);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contract-modal-title"
      onClick={onClose}
    >
      <div
        className="relative rounded-xl border border-slate-200 bg-white shadow-lg w-full max-w-4xl mx-4 max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {showReplaceWarning && (
          <div
            className="absolute inset-0 z-[60] flex items-center justify-center bg-black/45 p-4 rounded-xl"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="replace-contract-title"
          >
            <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
              <h3 id="replace-contract-title" className="font-semibold text-tuvia-dark text-base">
                Contrato existente
              </h3>
              <p className="text-sm text-tuvia-dark/80">{replaceContractMessage}</p>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReplaceWarning(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <PrimaryButton type="button" onClick={confirmReplaceAndGenerate}>
                  Confirmar
                </PrimaryButton>
              </div>
            </div>
          </div>
        )}
        <div className="bg-tuvia-light px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <h2 id="contract-modal-title" className="font-semibold text-tuvia-dark flex items-center gap-2">
            <FileSignature className="w-5 h-5" />
            Generar contratos laborales
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-600 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <p className="text-sm text-tuvia-dark/70">
            Obra: <strong>{projectName}</strong> · {workers.length} trabajador(es) seleccionado(s)
          </p>

          <div>
            <label className="block text-sm font-medium text-tuvia-dark mb-2">Tipo de contrato</label>
            <select
              value={selectedValue}
              onChange={(e) => setSelectedValue(e.target.value)}
              className="w-full max-w-xs rounded-lg border border-slate-200 px-4 py-2.5 text-sm"
            >
              <optgroup label="Tipos laborales">
                {CONTRACT_TYPES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </optgroup>
              {customTemplates.length > 0 && (
                <optgroup label="Plantillas personalizadas">
                  {customTemplates.map((t) => (
                    <option key={t.id} value={`custom:${t.id}`}>
                      {t.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-sm border-collapse">
              <thead className="bg-slate-50">
                <tr>
                  <th className="text-left py-2.5 px-4 font-medium text-tuvia-dark whitespace-nowrap">
                    Trabajador
                  </th>
                  <th className="text-left py-2.5 px-4 font-medium text-tuvia-dark whitespace-nowrap">
                    Puesto
                  </th>
                  <th className="text-left py-2.5 px-4 font-medium text-tuvia-dark whitespace-nowrap">
                    Salario
                  </th>
                  <th className="text-left py-2.5 px-4 font-medium text-tuvia-dark whitespace-nowrap">
                    Fecha inicio
                  </th>
                  {showFechaTermino && (
                    <th className="text-left py-2.5 px-4 font-medium text-tuvia-dark whitespace-nowrap">
                      Fecha término
                    </th>
                  )}
                  {showDuracionPrueba && (
                    <th className="text-left py-2.5 px-4 font-medium text-tuvia-dark whitespace-nowrap">
                      Duración prueba
                    </th>
                  )}
                  {showDuracionCapacitacion && (
                    <th className="text-left py-2.5 px-4 font-medium text-tuvia-dark whitespace-nowrap">
                      Duración capacitación
                    </th>
                  )}
                  <th className="text-left py-2.5 px-4 font-medium text-tuvia-dark whitespace-nowrap">
                    Ciudad contrato
                  </th>
                </tr>
              </thead>
              <tbody>
                {workers.map((w) => {
                  const ov = getOverrides(w.workerId);
                  return (
                    <tr key={w.workerId} className="border-t border-slate-100 hover:bg-slate-50/50">
                      <td className="py-2 px-4 font-medium text-tuvia-dark bg-slate-50/80">
                        {w.workerName}
                      </td>
                      <td className="py-2 px-4">
                        <input
                          type="text"
                          value={ov.puesto}
                          onChange={(e) => updateWorkerOverride(w.workerId, "puesto", e.target.value)}
                          placeholder="Ej: Albañil"
                          className="w-full min-w-[120px] rounded border border-slate-200 px-2 py-1.5 text-sm"
                        />
                      </td>
                      <td className="py-2 px-4">
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          value={ov.salario}
                          onChange={(e) => updateWorkerOverride(w.workerId, "salario", e.target.value)}
                          className="w-24 rounded border border-slate-200 px-2 py-1.5 text-sm text-right"
                        />
                      </td>
                      <td className="py-2 px-4">
                        <input
                          type="date"
                          value={ov.fecha_inicio}
                          onChange={(e) => updateWorkerOverride(w.workerId, "fecha_inicio", e.target.value)}
                          className="rounded border border-slate-200 px-2 py-1.5 text-sm"
                        />
                      </td>
                      {showFechaTermino && (
                        <td className="py-2 px-4">
                          <input
                            type="date"
                            value={ov.fecha_termino}
                            onChange={(e) =>
                              updateWorkerOverride(w.workerId, "fecha_termino", e.target.value)
                            }
                            className="rounded border border-slate-200 px-2 py-1.5 text-sm"
                          />
                        </td>
                      )}
                      {showDuracionPrueba && (
                        <td className="py-2 px-4">
                          <input
                            type="text"
                            value={ov.duracion_prueba}
                            onChange={(e) =>
                              updateWorkerOverride(w.workerId, "duracion_prueba", e.target.value)
                            }
                            placeholder="30 días"
                            className="w-28 rounded border border-slate-200 px-2 py-1.5 text-sm"
                          />
                        </td>
                      )}
                      {showDuracionCapacitacion && (
                        <td className="py-2 px-4">
                          <input
                            type="text"
                            value={ov.duracion_capacitacion}
                            onChange={(e) =>
                              updateWorkerOverride(w.workerId, "duracion_capacitacion", e.target.value)
                            }
                            placeholder="3 meses"
                            className="w-28 rounded border border-slate-200 px-2 py-1.5 text-sm"
                          />
                        </td>
                      )}
                      <td className="py-2 px-4">
                        <input
                          type="text"
                          value={ov.ciudad_contrato}
                          onChange={(e) =>
                            updateWorkerOverride(w.workerId, "ciudad_contrato", e.target.value)
                          }
                          placeholder="Ej: León, Gto."
                          className="w-36 rounded border border-slate-200 px-2 py-1.5 text-sm"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {error && (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}
        </div>

        <div className="shrink-0 px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <PrimaryButton onClick={onGenerateClick} disabled={generating}>
            {generating ? "Generando…" : "Generar contratos"}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}
