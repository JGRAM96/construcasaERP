"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { usePermissions } from "@/hooks/useUserRole";
import { CardContainer } from "@/components/ui/CardContainer";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { FormField } from "@/components/ui/FormField";
import { ContractVariablesCatalogPanel } from "@/components/contracts/ContractVariablesCatalogPanel";
import type { ContractVariableItem } from "@/components/contracts/ContractVariablesCatalogPanel";
import {
  extractTemplateVariableKeysFromHtml,
  classifyExtractedVariables,
} from "@/lib/contractTemplateVariableUtils";
import {
  FileText,
  Upload,
  Tag,
  Pencil,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
} from "lucide-react";

type VariablesCatalogResponse = {
  variables: ContractVariableItem[];
  acceptedAliasKeys: string[];
};

type TemplatePreview = {
  html: string;
  variables: string[];
};

type SavedTemplate = {
  id: string;
  type?: "contract" | "receipt";
  name: string;
  variables: string[];
  version: number;
  createdAt: string;
};

type TemplateDetail = {
  id: string;
  type: "contract" | "receipt";
  name: string;
  html: string;
  variables: string[];
  version: number;
  createdAt: string;
};

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64 ?? "");
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function normalizeVariableRows(rows: string[]): string[] {
  return rows.map((s) => s.trim()).filter(Boolean);
}

export default function ConfigContractsPage() {
  const {
    organizationId,
    permissions: p,
    loading: roleLoading,
  } = usePermissions();

  /** Gestión de plantillas: alta o edición (PATCH) según permisos en API */
  const canEditContractTemplates =
    p.contracts.canCreate || p.contracts.canEdit;
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);

  const [templates, setTemplates] = useState<SavedTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [preview, setPreview] = useState<TemplatePreview | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [uploadedHtml, setUploadedHtml] = useState("");
  const [variableRows, setVariableRows] = useState<string[]>([]);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(
    null
  );
  const [showAdvancedHtml, setShowAdvancedHtml] = useState(false);

  const [variablesCatalog, setVariablesCatalog] =
    useState<VariablesCatalogResponse | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  useEffect(() => {
    if (!organizationId) {
      setLoadingCatalog(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        setLoadingCatalog(true);
        setCatalogError(null);
        const data = await apiClient.get<VariablesCatalogResponse>(
          "/contracts/variables",
          getApiOptions(organizationId)
        );
        if (!cancelled) setVariablesCatalog(data);
      } catch (e) {
        if (!cancelled) {
          setCatalogError(
            e instanceof Error ? e.message : "No se pudo cargar el catálogo"
          );
        }
      } finally {
        if (!cancelled) setLoadingCatalog(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  const fetchTemplates = useCallback(async () => {
    if (!organizationId) return;
    try {
      setLoadingTemplates(true);
      const data = await apiClient.get<{ templates: SavedTemplate[] }>(
        "/contracts/templates?type=contract",
        getApiOptions(organizationId)
      );
      setTemplates(data.templates ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar plantillas");
    } finally {
      setLoadingTemplates(false);
    }
  }, [organizationId]);

  useEffect(() => {
    if (roleLoading || !organizationId || !canEditContractTemplates) return;
    fetchTemplates();
  }, [fetchTemplates, organizationId, canEditContractTemplates, roleLoading]);

  const resetEditor = () => {
    setPreview(null);
    setUploadedHtml("");
    setVariableRows([]);
    setTemplateName("");
    setEditingTemplateId(null);
    setShowAdvancedHtml(false);
    setError(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".docx")) {
      setError("Solo se permiten archivos DOCX");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("El archivo no debe superar 5MB");
      return;
    }
    setError(null);
    setPreview(null);
    setUploadedHtml("");
    setVariableRows([]);
    setTemplateName("");
    setEditingTemplateId(null);
    setShowAdvancedHtml(false);

    try {
      setUploading(true);
      const base64 = await fileToBase64(file);
      const data = await apiClient.post<{ html: string; variables: string[] }>(
        "/contracts/templates/upload",
        { fileBase64: base64 },
        opts
      );
      setPreview(data);
      setUploadedHtml(data.html);
      setVariableRows(
        data.variables?.length ? [...data.variables] : [""]
      );
      setTemplateName(
        file.name.replace(/\.docx$/i, "").replace(/_/g, " ") || "Mi plantilla"
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al procesar el archivo"
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const loadTemplateForEdit = async (id: string) => {
    setError(null);
    try {
      const data = await apiClient.get<{ template: TemplateDetail }>(
        `/contracts/templates/${id}`,
        opts
      );
      const t = data.template;
      setEditingTemplateId(t.id);
      setTemplateName(t.name);
      setUploadedHtml(t.html);
      const vars = (t.variables ?? []) as string[];
      setVariableRows(vars.length ? [...vars] : [""]);
      setPreview({ html: t.html, variables: vars });
      setShowAdvancedHtml(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al cargar la plantilla"
      );
    }
  };

  const handleSave = async () => {
    const name = templateName.trim();
    if (!name) {
      setError("El nombre de la plantilla es obligatorio");
      return;
    }
    if (!uploadedHtml.trim()) {
      setError("No hay HTML para guardar. Sube un DOCX o edita una plantilla.");
      return;
    }
    const variables = normalizeVariableRows(variableRows);
    setError(null);
    try {
      setSaving(true);
      if (editingTemplateId) {
        await apiClient.patch(
          `/contracts/templates/${editingTemplateId}`,
          {
            name,
            html: uploadedHtml,
            variables,
          },
          opts
        );
      } else {
        await apiClient.post(
          "/contracts/templates",
          {
            name,
            html: uploadedHtml,
            variables,
            type: "contract",
          },
          opts
        );
      }
      resetEditor();
      await fetchTemplates();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al guardar la plantilla"
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancelPreview = () => {
    resetEditor();
  };

  const updateVariableRow = (index: number, value: string) => {
    setVariableRows((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const removeVariableRow = (index: number) => {
    setVariableRows((prev) => prev.filter((_, i) => i !== index));
  };

  const addVariableRow = () => {
    setVariableRows((prev) => [...prev, ""]);
  };

  const matchedKeysInTemplate = useMemo(() => {
    const fromHtml = uploadedHtml
      ? extractTemplateVariableKeysFromHtml(uploadedHtml)
      : [];
    const fromRows = normalizeVariableRows(variableRows);
    return new Set([...fromHtml, ...fromRows]);
  }, [uploadedHtml, variableRows]);

  const variableClassification = useMemo(() => {
    if (!uploadedHtml.trim() || !variablesCatalog) return null;
    const extracted = extractTemplateVariableKeysFromHtml(uploadedHtml);
    const canon = new Set(
      variablesCatalog.variables.map((v) => v.key)
    );
    const aliases = new Set(variablesCatalog.acceptedAliasKeys ?? []);
    return classifyExtractedVariables(extracted, canon, aliases);
  }, [uploadedHtml, variablesCatalog]);

  if (!p.projects.canView) {
    return (
      <div className="max-w-2xl mx-auto">
        <CardContainer>
          <p className="text-slate-600">
            No tienes permiso para acceder a esta sección.
          </p>
          <AppLink
            href="/config"
            className="text-tuvia-primary hover:underline mt-2 inline-block"
          >
            Volver a configuración
          </AppLink>
        </CardContainer>
      </div>
    );
  }

  if (!roleLoading && !canEditContractTemplates) {
    return (
      <div className="max-w-2xl mx-auto">
        <CardContainer>
          <p className="text-slate-600">
            No tienes permiso para gestionar plantillas de contrato (crear o
            editar).
          </p>
          <AppLink
            href="/config"
            className="text-tuvia-primary hover:underline mt-2 inline-block"
          >
            Volver a configuración
          </AppLink>
        </CardContainer>
      </div>
    );
  }

  if (!organizationId) {
    return (
      <div className="max-w-2xl mx-auto">
        <CardContainer>
          <p className="text-slate-600">
            Debes pertenecer a una organización para gestionar plantillas.
          </p>
          <AppLink
            href="/config"
            className="text-tuvia-primary hover:underline mt-2 inline-block"
          >
            Volver a configuración
          </AppLink>
        </CardContainer>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-tuvia-dark">
          Plantillas de contrato
        </h1>
        <div className="flex items-center gap-4">
          <AppLink
            href="/config/contracts/editor"
            className="text-sm text-tuvia-primary hover:underline"
          >
            Editor visual
          </AppLink>
          <AppLink
            href="/config"
            className="text-sm text-tuvia-primary hover:underline"
          >
            ← Configuración
          </AppLink>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-700">
        <p className="font-medium text-tuvia-dark">Fuente canónica: HTML</p>
        <p className="mt-1 text-slate-600">
          Word (DOCX) solo sirve para editar y convertir. Lo que se guarda y lo
          que usa el motor de PDF es el <strong>HTML</strong> generado (misma
          ruta que la generación masiva con <code className="text-xs bg-white px-1 rounded">rawHtml</code>
          ).
        </p>
      </div>

      <p className="text-slate-600 text-sm">
        Sube un DOCX con placeholders{" "}
        <code className="bg-slate-100 px-1 rounded">{`{{worker.name}}`}</code>,{" "}
        <code className="bg-slate-100 px-1 rounded">{`{{project.name}}`}</code>, etc.
        Se convertirá a HTML; podrás revisar la vista previa y ajustar la lista de
        variables antes de guardar.
      </p>

      <ContractVariablesCatalogPanel
        variables={variablesCatalog?.variables ?? []}
        loading={loadingCatalog}
        error={catalogError}
        matchedKeys={matchedKeysInTemplate}
        title="Variables del contrato"
        description="Mismo catálogo que en el editor visual. Las claves presentes en el HTML o en la lista de variables se resaltan en verde. Copia el placeholder para usarlo en Word."
        className="rounded-lg border border-slate-200 bg-white px-4 py-4 shadow-sm"
      />

      {/* Upload */}
      <CardContainer>
        <h2 className="text-base font-semibold text-tuvia-dark mb-4 flex items-center gap-2">
          <Upload className="w-4 h-4" />
          Subir contrato DOCX
        </h2>
        <label className="block">
          <span className="sr-only">Seleccionar archivo</span>
          <input
            type="file"
            accept=".docx"
            onChange={handleFileChange}
            disabled={uploading}
            className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-tuvia-primary file:text-white hover:file:bg-tuvia-primary/90 file:cursor-pointer"
          />
        </label>
        {uploading && (
          <p className="mt-2 text-sm text-slate-500">Procesando archivo…</p>
        )}
      </CardContainer>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Preview & Save */}
      {preview && (
        <CardContainer>
          <h2 className="text-base font-semibold text-tuvia-dark mb-2 flex items-center gap-2">
            <FileText className="w-4 h-4" />
            {editingTemplateId ? "Editar plantilla" : "Vista previa y variables"}
          </h2>
          {editingTemplateId && (
            <p className="text-xs text-slate-500 mb-3">
              Al guardar se incrementa la versión y se actualiza el HTML en base
              de datos.
            </p>
          )}

          {variableClassification && (
            <div className="mb-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50/90 px-3 py-3 text-sm">
              <p className="font-medium text-tuvia-dark">
                Comprobación de placeholders en el HTML
              </p>
              {variableClassification.valid.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-emerald-800 mb-1.5">
                    ✓ Reconocidas ({variableClassification.valid.length})
                  </p>
                  <ul className="flex flex-wrap gap-1.5 list-none p-0 m-0">
                    {variableClassification.valid.map((k) => (
                      <li
                        key={k}
                        className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-xs text-emerald-950"
                      >
                        {`{{${k}}}`}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {variableClassification.unknown.length > 0 && (
                <div
                  className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2"
                  role="status"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-amber-950">
                        ⚠ Variables no reconocidas (
                        {variableClassification.unknown.length})
                      </p>
                      <p className="text-xs text-amber-900/85 mt-0.5">
                        No están en el catálogo ni en alias admitidos. Revisa
                        ortografía o actualiza la plantilla.
                      </p>
                      <ul className="mt-2 flex flex-wrap gap-1.5 list-none p-0 m-0">
                        {variableClassification.unknown.map((k) => (
                          <li
                            key={k}
                            className="rounded-md border border-amber-400/80 bg-amber-100/90 px-2 py-0.5 font-mono text-xs font-semibold text-amber-950"
                          >
                            {`{{${k}}}`}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
              {variableClassification.valid.length === 0 &&
                variableClassification.unknown.length === 0 && (
                  <p className="text-xs text-slate-500">
                    No se encontraron placeholders{" "}
                    <code className="bg-white px-0.5 rounded">{`{{...}}`}</code>{" "}
                    en el HTML.
                  </p>
                )}
            </div>
          )}

          <FormField label="Nombre de la plantilla" required>
            <input
              type="text"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder="Ej: Contrato de trabajo"
              className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-tuvia-primary focus:outline-none focus:ring-1 focus:ring-tuvia-primary"
            />
          </FormField>

          <div className="mt-4">
            <p className="text-sm font-medium text-slate-800 mb-2">
              Vista previa HTML (solo lectura)
            </p>
            <div className="rounded-lg border border-slate-200 overflow-hidden bg-white">
              <iframe
                title="Vista previa plantilla"
                sandbox=""
                srcDoc={uploadedHtml}
                className="w-full min-h-[280px] border-0"
              />
            </div>
          </div>

          <div className="mt-3">
            <button
              type="button"
              onClick={() => setShowAdvancedHtml((v) => !v)}
              className="inline-flex items-center gap-1 text-sm font-medium text-tuvia-primary hover:underline"
            >
              {showAdvancedHtml ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
              Editar HTML (avanzado)
            </button>
            {showAdvancedHtml && (
              <textarea
                value={uploadedHtml}
                onChange={(e) => {
                  setUploadedHtml(e.target.value);
                  setPreview((p) =>
                    p ? { ...p, html: e.target.value } : p
                  );
                }}
                rows={12}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-tuvia-primary focus:outline-none focus:ring-1 focus:ring-tuvia-primary"
                spellCheck={false}
              />
            )}
          </div>

          <div className="mt-6">
            <p className="text-sm font-medium text-slate-800 mb-2 flex items-center gap-2">
              <Tag className="w-4 h-4" />
              Variables (JSON de nombres, sin llaves)
            </p>
            <p className="text-xs text-slate-500 mb-3">
              Deben coincidir con los placeholders del HTML (p. ej.{" "}
              <code className="bg-slate-100 px-0.5 rounded">{`{{worker.name}}`}</code>
              ). Puedes añadir, quitar o renombrar filas; el motor usa esta lista
              junto con el HTML al generar el PDF.
            </p>
            <ul className="space-y-2">
              {variableRows.map((row, index) => (
                <li key={index} className="flex items-center gap-2">
                  <span className="text-slate-400 text-sm w-6 shrink-0">
                    {index + 1}.
                  </span>
                  <input
                    type="text"
                    value={row}
                    onChange={(e) =>
                      updateVariableRow(index, e.target.value)
                    }
                    placeholder="nombre_variable"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-tuvia-primary focus:outline-none focus:ring-1 focus:ring-tuvia-primary"
                  />
                  <button
                    type="button"
                    onClick={() => removeVariableRow(index)}
                    className="p-2 rounded-lg text-red-600 hover:bg-red-50 shrink-0"
                    title="Quitar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={addVariableRow}
              className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-tuvia-primary hover:underline"
            >
              <Plus className="w-4 h-4" />
              Añadir variable
            </button>
          </div>

          <div className="mt-6 flex gap-3 flex-wrap">
            <PrimaryButton onClick={handleSave} disabled={saving}>
              {saving
                ? "Guardando…"
                : editingTemplateId
                  ? "Guardar cambios"
                  : "Guardar plantilla"}
            </PrimaryButton>
            <button
              type="button"
              onClick={handleCancelPreview}
              className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800"
            >
              Cancelar
            </button>
          </div>
        </CardContainer>
      )}

      {/* List */}
      <CardContainer>
        <h2 className="text-base font-semibold text-tuvia-dark mb-4">
          Plantillas guardadas ({templates.length})
        </h2>
        {loadingTemplates ? (
          <p className="text-sm text-slate-500">Cargando…</p>
        ) : templates.length === 0 ? (
          <p className="text-sm text-slate-500">
            No hay plantillas. Sube un archivo DOCX para crear la primera.
          </p>
        ) : (
          <ul className="space-y-3">
            {templates.map((t) => (
              <li
                key={t.id}
                className="flex items-center justify-between gap-3 border-b border-slate-100 last:border-0 pb-3 last:pb-0 flex-wrap"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-800">{t.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    v{t.version ?? 1} ·{" "}
                    {(t.variables?.length ?? 0) > 0
                      ? `${t.variables.length} variable(s)`
                      : "sin variables"}{" "}
                    · {new Date(t.createdAt).toLocaleDateString("es-MX")}
                  </p>
                  {(t.variables?.length ?? 0) > 0 && (
                    <p className="text-xs text-slate-400 mt-1 truncate max-w-full">
                      {t.variables.join(", ")}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <AppLink
                    href={`/config/contracts/editor?templateId=${encodeURIComponent(t.id)}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-tuvia-primary/40 bg-tuvia-primary/5 px-3 py-1.5 text-sm font-medium text-tuvia-primary hover:bg-tuvia-primary/10"
                  >
                    <Pencil className="w-4 h-4" />
                    Editor visual
                  </AppLink>
                  <button
                    type="button"
                    onClick={() => void loadTemplateForEdit(t.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Editar aquí
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContainer>
    </div>
  );
}
