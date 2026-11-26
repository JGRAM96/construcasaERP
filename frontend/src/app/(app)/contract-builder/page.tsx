"use client";

import { useEffect, useRef, useState, useCallback, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, X } from "lucide-react";
import { apiClient } from "@/lib/apiClient";

type ContractType =
  | "precio_alzado"
  | "administracion"
  | "remodelacion"
  | "obra_parcial"
  | "servicios_tecnicos"
  | "laboral_indefinido"
  | "laboral_capacitacion"
  | "laboral_determinado"
  | "laboral_prueba"
  | "laboral_temporada"
  | "laboral_obra";

type ClientType = "persona_fisica" | "persona_moral" | "";

type ClauseStatus = "OBL" | "REC" | "COND" | "OPC";

type ClauseOption = {
  clauseCode: string;
  category: string;
  title: string;
  status: ClauseStatus;
  enabled: boolean;
  locked: boolean;
  resume?: string | null;
  variables: Array<{ variable: string; label: string }>;
};

const OBRA_TYPES: { value: ContractType; label: string }[] = [
  { value: "precio_alzado", label: "Precio alzado" },
  { value: "administracion", label: "Administración" },
  { value: "remodelacion", label: "Remodelación" },
  { value: "obra_parcial", label: "Obra parcial" },
  { value: "servicios_tecnicos", label: "Servicios técnicos" },
];

const LABOR_TYPES: { value: ContractType; label: string }[] = [
{ value: "laboral_indefinido", label: "Contrato laboral indefinido" },
  { value: "laboral_capacitacion", label: "Contrato de capacitación" },
  { value: "laboral_determinado", label: "Contrato por tiempo determinado" },
  { value: "laboral_prueba", label: "Contrato de período de prueba" },
  { value: "laboral_temporada", label: "Contrato por temporada" },
  { value: "laboral_obra", label: "Contrato por obra determinada" }

];

const CONSTRUCTION_TYPES = OBRA_TYPES;

const CONTRACT_TYPES = [...CONSTRUCTION_TYPES, ...LABOR_TYPES];

const CLIENT_TYPES: { value: ClientType; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "persona_fisica", label: "Persona física" },
  { value: "persona_moral", label: "Persona moral" },
];

const STATUS_BAR_COLORS: Record<ClauseStatus, string> = {
  OBL: "border-l-blue-500",
  REC: "border-l-tuvia-secondary",
  COND: "border-l-amber-500",
  OPC: "border-l-slate-400",
};

const STATUS_LABELS: Record<ClauseStatus, string> = {
  OBL: "Obligatoria",
  REC: "Recomendada",
  COND: "Condicional",
  OPC: "Opcional",
};

function groupByCategory(clauses: ClauseOption[]): Map<string, ClauseOption[]> {
  const map = new Map<string, ClauseOption[]>();
  for (const c of clauses) {
    const cat = c.category || "Otros";
    if (!map.has(cat)) map.set(cat, []);
    map.get(cat)!.push(c);
  }
  for (const arr of map.values()) {
    arr.sort((a, b) => a.clauseCode.localeCompare(b.clauseCode));
  }
  return map;
}

const VALID_TYPES = new Set(CONTRACT_TYPES.map((o) => o.value));

function ContractBuilderPageInner() {
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type");
  const initialType =
    typeParam && VALID_TYPES.has(typeParam as ContractType)
      ? (typeParam as ContractType)
      : "precio_alzado";
  const [contractType, setContractType] = useState<ContractType>(initialType);
  const [clientType, setClientType] = useState<ClientType>("");
  const [clauses, setClauses] = useState<ClauseOption[]>([]);
  const [loadingClauses, setLoadingClauses] = useState(false);
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(new Set());
  const [formData, setFormData] = useState<Record<string, string>>({});
  const formDataRef = useRef(formData);
  formDataRef.current = formData;
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [loadingGenerate, setLoadingGenerate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeactivateClause, setPendingDeactivateClause] = useState<string | null>(null);
  const fetchOptions = useCallback(async () => {
    setLoadingClauses(true);
    setError(null);
    try {
      const params = new URLSearchParams({ contractType });
      if (clientType) params.set("clientType", clientType);
      const res = await apiClient.raw(`/legal/options?${params}`, { method: "GET" });
      if (res.status === 403) {
        const err = await res.json().catch(() => ({}));
        setError(err.message || "Necesitas actualizar tu plan para usar esta función.");
        return;
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Error ${res.status}`);
      }
      const data: ClauseOption[] = await res.json();
      setClauses(data);

      const newSelected = new Set<string>();
      for (const c of data) {
        if (c.enabled) newSelected.add(c.clauseCode);
      }
      setSelectedCodes(newSelected);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar opciones");
    } finally {
      setLoadingClauses(false);
    }
  }, [contractType, clientType]);

  useEffect(() => {
    fetchOptions();
  }, [fetchOptions]);

  const hasSyncedFromUrl = useRef(false);
  useEffect(() => {
    if (hasSyncedFromUrl.current) return;
    const t = searchParams.get("type");
    if (t && VALID_TYPES.has(t as ContractType)) {
      hasSyncedFromUrl.current = true;
      setContractType(t as ContractType);
    }
  }, [searchParams]);

  const toggleClause = (code: string, locked: boolean) => {
    const isSelected = selectedCodes.has(code);
    if (isSelected && locked) {
      setPendingDeactivateClause(code);
      return;
    }
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
    setPreviewText(null);
  };

  const confirmDeactivateClause = () => {
    if (pendingDeactivateClause) {
      setSelectedCodes((prev) => {
        const next = new Set(prev);
        next.delete(pendingDeactivateClause);
        return next;
      });
      setPreviewText(null);
      setPendingDeactivateClause(null);
    }
  };

  const buildPayload = () => {
    const currentFormData = formDataRef.current;
    const data: Record<string, string> = {};
    variableMap.forEach((_, key) => {
      const val = currentFormData[key];
      data[key] = val != null ? String(val) : "";
    });
    Object.entries(currentFormData).forEach(([k, v]) => {
      if (!(k in data)) {
        data[k] = v != null ? String(v) : "";
      }
    });
    return {
      contract_type: contractType,
      data,
      selected_clause_codes: Array.from(selectedCodes),
    };
  };

  const handlePreview = async () => {
    setLoadingPreview(true);
    setError(null);
    setPreviewText(null);
    try {
      const payload = buildPayload();
      const res = await apiClient.raw("/contracts/preview", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (res.status === 403) {
        const err = await res.json().catch(() => ({})) as { message?: string };
        setError(err.message || "Necesitas actualizar tu plan para usar esta función.");
        return;
      }
      const result = await res.json();
      if (result.validation_error) {
        const missingLabels = (Array.isArray(result.missing) ? result.missing : []).map(
          (v: string) => variableLabelMap.get(v) || v
        );
        setError(
          "Faltan completar los siguientes campos:\n\n" + missingLabels.join("\n")
        );
        const firstMissing = result.missing?.[0];
        if (firstMissing) {
          const el = document.querySelector(
            `input[name="${firstMissing}"]`
          ) as HTMLInputElement | null;
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
            el.focus();
          }
        }
        return;
      }
      if (!res.ok) {
        throw new Error(result.message || `Error ${res.status}`);
      }
      setPreviewText(result.contractText);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al generar la vista previa"
      );
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleGenerate = async () => {
    const payload = buildPayload();
    setLoadingGenerate(true);
    setError(null);
    try {
      const res = await apiClient.raw("/contracts/generate", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (res.status === 403) {
        const err = await res.json().catch(() => ({})) as { message?: string };
        setError(err.message || "Necesitas actualizar tu plan para usar esta función.");
        return;
      }
      const contentType = res.headers.get("Content-Type") || "";
      if (contentType.includes("application/json")) {
        const result = await res.json();
        if (result.validation_error) {
          const missingLabels = (Array.isArray(result.missing) ? result.missing : []).map(
            (v: string) => variableLabelMap.get(v) || v
          );
          setError(
            "Faltan completar los siguientes campos:\n\n" + missingLabels.join("\n")
          );
          const firstMissing = result.missing?.[0];
          if (firstMissing) {
            const el = document.querySelector(
              `input[name="${firstMissing}"]`
            ) as HTMLInputElement | null;
            if (el) {
              el.scrollIntoView({ behavior: "smooth", block: "center" });
              el.focus();
            }
          }
          return;
        }
        if (!res.ok) {
          throw new Error(result.message || result.error || `Error ${res.status}`);
        }
      } else if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Error ${res.status}`);
      }
      const contractId = res.headers.get("X-Contract-Id");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = contractId
        ? `${contractId}.pdf`
        : `contrato_${contractType}_${Date.now()}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al descargar el PDF"
      );
    } finally {
      setLoadingGenerate(false);
    }
  };

  const groupedClauses = useMemo(
    () => groupByCategory(clauses),
    [clauses]
  );

  const variableMap = useMemo(() => {
    const map = new Map<string, { variable: string; label: string }>();
    const selectedClauses = clauses.filter((c) =>
      selectedCodes.has(c.clauseCode)
    );
    selectedClauses.forEach((clause) => {
      (clause.variables || []).forEach((v) => {
        if (!map.has(v.variable)) {
          map.set(v.variable, v);
        }
      });
    });
    return map;
  }, [clauses, selectedCodes]);

  const variableLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    clauses.forEach((c) => {
      (c.variables || []).forEach((v) => {
        map.set(v.variable, v.label);
      });
    });
    return map;
  }, [clauses]);

  const inputClass =
    "w-full px-3 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-slate-500 focus:border-slate-500 outline-none transition text-sm";

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100">
          <h2 className="text-lg font-semibold text-slate-900 mb-1">
            Contrato avanzado
          </h2>
          <p className="text-sm text-slate-500">
            Selecciona tipo de contrato, cliente y cláusulas para personalizar tu documento
          </p>
        </div>

        <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Tipo de contrato
                </label>
                <select
                  value={contractType}
                  onChange={(e) =>
                    setContractType(e.target.value as ContractType)
                  }
                  className={inputClass}
                >
                  <optgroup label="Contratos de obra">
                    {OBRA_TYPES.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Contratos laborales">
                    {LABOR_TYPES.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Tipo de cliente
                </label>
                <select
                  value={clientType}
                  onChange={(e) =>
                    setClientType(e.target.value as ClientType)
                  }
                  className={inputClass}
                >
                  {CLIENT_TYPES.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loadingClauses ? (
              <p className="text-slate-500 text-sm">Cargando cláusulas…</p>
            ) : clauses.length === 0 ? (
              <p className="text-slate-500 text-sm">
                No hay cláusulas disponibles para esta combinación.
              </p>
            ) : (
              <div className="space-y-6">
                {Array.from(groupedClauses.entries())
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([categoryName, categoryClauses]) => (
                    <div key={categoryName}>
                    <h3 className="text-sm font-semibold text-slate-600 mb-3 uppercase tracking-wide">
                      {categoryName}
                    </h3>
                      <div className="space-y-0">
                        {categoryClauses.map((clause) => {
                          const clauseVars = clause.variables || [];
                          return (
                            <div
                              key={clause.clauseCode}
                              className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start border-b border-slate-100 py-4 first:pt-0 last:border-0"
                            >
                              {/* LEFT: checkbox, clauseCode, title, status bar */}
                              <div
                                className={`border-l-4 pl-4 rounded-r ${STATUS_BAR_COLORS[clause.status]}`}
                                title={STATUS_LABELS[clause.status]}
                              >
                                <label className="flex items-start gap-2 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={selectedCodes.has(
                                      clause.clauseCode
                                    )}
                                    onChange={() =>
                                      toggleClause(
                                        clause.clauseCode,
                                        clause.locked
                                      )
                                    }
                                    className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-600 focus:ring-slate-500 shrink-0"
                                  />
                                  <div>
                                    <div className="text-xs text-slate-500">
                                      {clause.clauseCode}
                                    </div>
                                    <div className="text-sm font-medium text-slate-800 mt-0.5">
                                      {clause.title}
                                    </div>
                                    {clause.locked && (
                                      <div className="mt-1.5 inline-flex items-center gap-1 text-xs text-amber-600">
                                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                        <span>Cláusula recomendada por estructura legal</span>
                                      </div>
                                    )}
                                  </div>
                                </label>
                              </div>

                              {/* RIGHT: inputs for variables used by this clause + resume */}
                              <div className="space-y-3">
                                {selectedCodes.has(clause.clauseCode) &&
                                  clauseVars.map((v) => {
                                    const isDate =
                                      v.variable === "fecha_inicio" ||
                                      v.variable === "fecha_termino";
                                    return (
                                      <div key={`${clause.clauseCode}-${v.variable}`}>
                                        <label className="block text-xs text-slate-500 mb-1">
                                          {v.label}
                                        </label>
                                        <input
                                          name={v.variable}
                                          type={isDate ? "date" : "text"}
                                          className={inputClass}
                                          value={formData[v.variable] || ""}
                                          onChange={(e) =>
                                            setFormData((prev) => ({
                                              ...prev,
                                              [v.variable]: e.target.value,
                                            }))
                                          }
                                          placeholder={
                                            isDate ? undefined : v.label
                                          }
                                        />
                                      </div>
                                    );
                                  })}
                                {selectedCodes.has(clause.clauseCode) &&
                                  clause.resume && (
                                    <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 leading-relaxed">
                                      <span className="font-medium text-slate-700">¿Qué significa?</span>
                                      <div className="mt-1">{clause.resume}</div>
                                    </div>
                                  )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
              </div>
            )}

            {error && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm whitespace-pre-line">
                {error}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={handlePreview}
                disabled={
                  loadingPreview ||
                  loadingClauses ||
                  selectedCodes.size === 0
                }
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium rounded-xl text-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loadingPreview ? "Generando…" : "Vista previa"}
              </button>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={
                  loadingGenerate ||
                  loadingClauses ||
                  selectedCodes.size === 0
                }
                className="px-5 py-2.5 bg-tuvia-secondary hover:bg-tuvia-secondary/90 text-white font-medium rounded-lg text-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loadingGenerate ? "Generando PDF…" : "Generar PDF"}
              </button>
            </div>
          </div>
        </div>

      {pendingDeactivateClause && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-md mx-4 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-900">Advertencia legal</h2>
              <button
                type="button"
                onClick={() => setPendingDeactivateClause(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              Esta cláusula forma parte de la estructura legal recomendada para este tipo de contrato.
              Desactivarla podría afectar la validez o seguridad jurídica del documento.
              Se recomienda mantenerla activa salvo asesoría legal.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => setPendingDeactivateClause(null)}
                className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDeactivateClause}
                className="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium"
              >
                Desactivar cláusula
              </button>
            </div>
          </div>
        </div>
      )}

      {previewText && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="bg-tuvia-light px-6 py-4 border-b border-slate-200">
            <h2 className="font-semibold text-slate-800">
              Vista previa del contrato
            </h2>
          </div>
          <div className="max-h-[60vh] overflow-y-auto p-6 bg-tuvia-light">
              <div
                className="max-w-[800px] mx-auto bg-white p-10 text-slate-800 rounded-lg shadow-sm"
                style={{
                  fontFamily: "'Times New Roman', Times, serif",
                  lineHeight: 1.6,
                }}
              >
                {previewText.split(/\n\n+/).map((block, i) =>
                  block.startsWith("## ") ? (
                    <h2
                      key={i}
                      className="text-base font-bold text-tuvia-dark mt-8 first:mt-0"
                    >
                      {block.slice(3)}
                    </h2>
                  ) : (
                    <p
                      key={i}
                      className="text-slate-800 leading-[1.6] text-justify"
                    >
                      {block.split("\n").map((line, j) => (
                        <span key={j}>
                          {line}
                          {j < block.split("\n").length - 1 && <br />}
                        </span>
                      ))}
                    </p>
                  )
                )}
              </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ContractBuilderPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-tuvia-dark/60">
          Cargando constructor de contratos…
        </div>
      }
    >
      <ContractBuilderPageInner />
    </Suspense>
  );
}
