"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { useSearchParams } from "next/navigation";
import DOMPurify from "dompurify";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { usePermissions } from "@/hooks/useUserRole";
import { CardContainer } from "@/components/ui/CardContainer";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import {
  ContractTemplateRichEditor,
  type ContractTemplateRichEditorHandle,
} from "@/components/contracts/ContractTemplateRichEditor";
import { AlertTriangle, FileText, Eye, Loader2 } from "lucide-react";
import { semanticFallbackLocal } from "@/lib/contractTemplateFallbacks";
import { extractTemplateVariableKeysFromHtml } from "@/lib/contractTemplateVariableUtils";
import {
  ContractVariablesCatalogPanel,
  type ContractVariableItem,
} from "@/components/contracts/ContractVariablesCatalogPanel";

type ProjectOption = { id: string; name: string };
type WorkerOption = { id: string; name: string };

type VariablesCatalogResponse = {
  variables: ContractVariableItem[];
  acceptedAliasKeys: string[];
};

/** Misma idea que `renderTemplate` en backend: `{{a.b}}`, fallbacks semánticos si falta valor. */
function renderTemplateLocal(
  template: string,
  variables: Record<string, unknown>
): string {
  return template.replace(/\{\{(.*?)\}\}/g, (_, rawKey: string) => {
    const path = rawKey.trim().split(".").filter(Boolean);
    if (path.length === 0) return "";
    let acc: unknown = variables;
    for (const k of path) {
      if (acc === null || acc === undefined || typeof acc !== "object") {
        return semanticFallbackLocal(path);
      }
      acc = (acc as Record<string, unknown>)[k];
    }
    if (acc === undefined || acc === null) return semanticFallbackLocal(path);
    if (typeof acc === "object") return "";
    return String(acc);
  });
}

/** Datos de ejemplo para la vista previa (no llama al backend). Fechas en español como en PDF. */
function buildPreviewSample(): Record<string, unknown> {
  return {
    worker: {
      name: "Juan Pérez García",
      position: "Oficial de albañilería",
      rfc: "XAXX010101000",
      curp: "XAXX010101HDFXXX01",
      nss: "12345678901",
    },
    project: {
      name: "Residencial Los Pinos",
      clientName: "Cliente ejemplo",
      location: "Ciudad de México",
    },
    organization: {
      name: "Constructora Demo S.A. de C.V.",
    },
    salary: { daily: 571.43, weekly: 4000 },
    dates: {
      today: "17 de abril de 2026",
      start: "15 de enero de 2025",
      end: "19 de abril de 2026",
      projectStart: "1 de enero de 2025",
      assignmentDate: "10 de enero de 2025",
      payrollWeekStart: "14 de abril de 2026",
    },
    nombre: "Juan Pérez García",
    puesto: "Oficial de albañilería",
    salario: "4000",
    nombre_obra: "Residencial Los Pinos",
    nombre_empresa: "Constructora Demo S.A. de C.V.",
    nombre_cliente: "Cliente ejemplo",
    fecha_inicio: "15 de enero de 2025",
    fecha_termino: "15 de julio de 2026",
  };
}

/** True si el HTML no tiene texto visible (solo etiquetas o vacío). */
function isTemplateEffectivelyEmpty(html: string): boolean {
  const t = html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return t.length === 0;
}

/**
 * Sanitiza HTML antes de `dangerouslySetInnerHTML` (vista previa / capa de resaltado).
 * Solo en cliente: DOMPurify requiere DOM; en SSR se devuelve el string (primer pintado).
 */
function sanitizeContractHtml(html: string): string {
  if (typeof window === "undefined") {
    return html;
  }
  return DOMPurify.sanitize(html);
}

export type CustomTemplateKind = "contract" | "receipt";

export type ContractTemplateEditorContentProps = {
  templateType: CustomTemplateKind;
  listPath: string;
  editorPath: string;
  pageTitle: string;
  backLinkLabel: string;
  saveContextHint: string;
};

type LoadedTemplateDetail = {
  id: string;
  type: CustomTemplateKind;
  name: string;
  html: string;
  variables: string[];
  version: number;
  createdAt: string;
};

export function ContractTemplateEditorContent({
  templateType,
  listPath,
  editorPath,
  pageTitle,
  backLinkLabel,
  saveContextHint,
}: ContractTemplateEditorContentProps) {
  const searchParams = useSearchParams();
  const templateIdParam = searchParams.get("templateId")?.trim() ?? "";
  const isEditMode = Boolean(templateIdParam);

  const [template, setTemplate] = useState("");
  const [catalog, setCatalog] = useState<VariablesCatalogResponse | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const templateEditorRef = useRef<ContractTemplateRichEditorHandle>(null);
  /** Evita PATCH tras carga o cuando no hay cambios respecto al último guardado (manual o auto). */
  const lastSyncedRef = useRef<{ name: string; html: string } | null>(null);

  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [projectId, setProjectId] = useState("");
  const [workers, setWorkers] = useState<WorkerOption[]>([]);
  const [loadingWorkers, setLoadingWorkers] = useState(false);
  const [workerId, setWorkerId] = useState("");

  /** Si es false, la vista previa solo usa datos de ejemplo (sin obra/trabajador). */
  const [previewWithRealData, setPreviewWithRealData] = useState(false);

  const [liveHtml, setLiveHtml] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewMissing, setPreviewMissing] = useState<string[] | null>(null);

  const [templateName, setTemplateName] = useState("");
  const templateRef = useRef(template);
  const templateNameRef = useRef(templateName);
  templateRef.current = template;
  templateNameRef.current = templateName;

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  /** Autosave solo en modo edición; mensajes breves. */
  const [autoSaveText, setAutoSaveText] = useState<string | null>(null);
  const [autoSaveError, setAutoSaveError] = useState<string | null>(null);

  const [loadingEditTemplate, setLoadingEditTemplate] = useState(false);
  const [loadTemplateError, setLoadTemplateError] = useState<string | null>(
    null
  );

  const { organizationId, permissions: p, loading: roleLoading } =
    usePermissions();

  const canEditTemplates = p.contracts.canCreate || p.contracts.canEdit;
  const canListProjects = p.projects.canView;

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
        if (!cancelled) setCatalog(data);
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

  /** Sin `templateId`, modo plantilla nueva: vaciar borrador al navegar desde edición. */
  useEffect(() => {
    if (!templateIdParam) {
      setTemplate("");
      setTemplateName("");
      setLoadTemplateError(null);
      lastSyncedRef.current = null;
    }
  }, [templateIdParam]);

  /** Carga plantilla existente: ?templateId= */
  useEffect(() => {
    if (!organizationId || !templateIdParam) {
      setLoadTemplateError(null);
      setLoadingEditTemplate(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingEditTemplate(true);
      setLoadTemplateError(null);
      try {
        const data = await apiClient.get<{ template: LoadedTemplateDetail }>(
          `/contracts/templates/${templateIdParam}`,
          getApiOptions(organizationId)
        );
        const t = data.template;
        if (!cancelled && t) {
          if (t.type !== templateType) {
            setLoadTemplateError(
              "Esta plantilla pertenece a otro tipo. Abre el editor correcto desde la lista."
            );
            setTemplate("");
            setTemplateName("");
            return;
          }
          setTemplate(t.html);
          setTemplateName(t.name);
          lastSyncedRef.current = { name: t.name, html: t.html };
        }
      } catch (e) {
        if (!cancelled) {
          setLoadTemplateError(
            e instanceof Error
              ? e.message
              : "No se pudo cargar la plantilla para editar."
          );
          setTemplate("");
          setTemplateName("");
        }
      } finally {
        if (!cancelled) setLoadingEditTemplate(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, templateIdParam, templateType]);

  useEffect(() => {
    if (!organizationId || !canListProjects || !previewWithRealData) {
      setProjects([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingProjects(true);
      try {
        const data = await apiClient.get<{ projects: ProjectOption[] }>(
          "/projects",
          getApiOptions(organizationId)
        );
        if (!cancelled) setProjects(data.projects ?? []);
      } catch {
        if (!cancelled) setProjects([]);
      } finally {
        if (!cancelled) setLoadingProjects(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, canListProjects, previewWithRealData]);

  useEffect(() => {
    if (!organizationId || !projectId || !previewWithRealData) {
      setWorkers([]);
      setWorkerId("");
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingWorkers(true);
      try {
        const data = await apiClient.get<{ workers: WorkerOption[] }>(
          `/projects/${projectId}/workers`,
          getApiOptions(organizationId)
        );
        if (!cancelled) {
          setWorkers(data.workers ?? []);
          setWorkerId("");
        }
      } catch {
        if (!cancelled) {
          setWorkers([]);
          setWorkerId("");
        }
      } finally {
        if (!cancelled) setLoadingWorkers(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizationId, projectId, previewWithRealData]);

  const matchedKeysInTemplate = useMemo(
    () => new Set(extractTemplateVariableKeysFromHtml(template)),
    [template]
  );

  /** Vista previa en servidor solo con toggle + obra + trabajador */
  useEffect(() => {
    if (
      !previewWithRealData ||
      !organizationId ||
      !workerId ||
      !projectId
    ) {
      setLiveHtml(null);
      setPreviewLoading(false);
      setPreviewError(null);
      setPreviewMissing(null);
      return;
    }

    setPreviewError(null);
    setPreviewMissing(null);
    setPreviewLoading(true);

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await apiClient.post<{ contractText: string }>(
            "/contracts/preview",
            { template, workerId, projectId },
            getApiOptions(organizationId)
          );
          if (!cancelled) {
            setLiveHtml(res.contractText ?? "");
            setPreviewError(null);
            setPreviewMissing(null);
          }
        } catch (e) {
          const err = e as Error & {
            status?: number;
            body?: { missing?: string[]; message?: string; error?: string };
          };
          if (!cancelled) {
            setLiveHtml(null);
            setPreviewError(err.message || "Error al generar la vista previa");
            setPreviewMissing(err.body?.missing ?? null);
          }
        } finally {
          if (!cancelled) setPreviewLoading(false);
        }
      })();
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      setPreviewLoading(false);
    };
  }, [
    previewWithRealData,
    organizationId,
    workerId,
    projectId,
    template,
  ]);

  /** Mientras no hay obra/trabajador, sustitución local con datos ficticios. */
  const localPreviewHtml = useMemo(() => {
    const sample = buildPreviewSample();
    return renderTemplateLocal(template, sample);
  }, [template]);

  const hasMissingPreviewVars =
    previewWithRealData &&
    Boolean(workerId && projectId) &&
    Boolean(previewMissing && previewMissing.length > 0);

  const useServerPreview =
    previewWithRealData &&
    Boolean(workerId && projectId) &&
    !previewError &&
    liveHtml !== null;

  const safePreviewHtml = useMemo(
    () =>
      sanitizeContractHtml(
        useServerPreview
          ? (liveHtml as string)
          : localPreviewHtml || "<p class='text-slate-400'>…</p>"
      ),
    [useServerPreview, liveHtml, localPreviewHtml]
  );

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 4500);
    return () => clearTimeout(t);
  }, [toastMessage]);

  /** Oculta "Guardado automáticamente" tras unos segundos. */
  useEffect(() => {
    if (autoSaveText !== "Guardado automáticamente") return;
    const t = window.setTimeout(() => setAutoSaveText(null), 4000);
    return () => clearTimeout(t);
  }, [autoSaveText]);

  useEffect(() => {
    if (!autoSaveError) return;
    const t = window.setTimeout(() => setAutoSaveError(null), 8000);
    return () => clearTimeout(t);
  }, [autoSaveError]);

  const AUTOSAVE_DEBOUNCE_MS = 2500;

  /** Autosave: solo con `?templateId=`, debounce ~2,5 s, PATCH si hay cambios. */
  useEffect(() => {
    if (!isEditMode || !templateIdParam || !organizationId) return;
    if (loadingEditTemplate) return;
    if (!canEditTemplates) return;
    if (!p.contracts.canEdit) return;
    if (saving) return;

    const name = templateName.trim();
    const html = template;
    if (!name || isTemplateEffectivelyEmpty(html)) return;

    const prev = lastSyncedRef.current;
    if (prev && prev.name === name && prev.html === html) return;

    const timer = window.setTimeout(() => {
      const n = templateNameRef.current.trim();
      const h = templateRef.current;
      if (!n || isTemplateEffectivelyEmpty(h)) return;
      const cur = lastSyncedRef.current;
      if (cur && cur.name === n && cur.html === h) return;

      void (async () => {
        try {
          setAutoSaveError(null);
          setAutoSaveText("Guardando…");
          await apiClient.patch(
            `/contracts/templates/${templateIdParam}`,
            {
              name: n,
              html: h,
              variables: extractTemplateVariableKeysFromHtml(h),
            },
            getApiOptions(organizationId)
          );
          /* Solo si el usuario no cambió el contenido durante el PATCH */
          const nNow = templateNameRef.current.trim();
          const hNow = templateRef.current;
          if (nNow === n && hNow === h) {
            lastSyncedRef.current = { name: n, html: h };
            setAutoSaveText("Guardado automáticamente");
          } else {
            setAutoSaveText(null);
          }
        } catch (e) {
          const err = e as Error & { message?: string };
          setAutoSaveText(null);
          setAutoSaveError(
            err.message ||
              "No se pudo guardar automáticamente. Usa «Guardar cambios»."
          );
        }
      })();
    }, AUTOSAVE_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [
    isEditMode,
    templateIdParam,
    organizationId,
    loadingEditTemplate,
    canEditTemplates,
    p.contracts.canEdit,
    saving,
    template,
    templateName,
  ]);

  const handleSaveTemplate = useCallback(async () => {
    if (!organizationId) return;
    const name = templateName.trim();
    if (!name) {
      setSaveError("Indica un nombre para la plantilla.");
      return;
    }
    if (isTemplateEffectivelyEmpty(template)) {
      setSaveError("La plantilla está vacía.");
      return;
    }
    setSaveError(null);
    setSaving(true);
    setAutoSaveText(null);
    try {
      const variables = extractTemplateVariableKeysFromHtml(template);
      if (isEditMode && templateIdParam) {
        await apiClient.patch(
          `/contracts/templates/${templateIdParam}`,
          { name, html: template, variables },
          getApiOptions(organizationId)
        );
        lastSyncedRef.current = { name, html: template };
        setToastMessage("Plantilla actualizada correctamente.");
      } else {
        await apiClient.post(
          "/contracts/templates",
          { name, html: template, type: templateType },
          getApiOptions(organizationId)
        );
        setToastMessage("Plantilla guardada correctamente.");
      }
    } catch (e) {
      const err = e as Error & { message?: string };
      setSaveError(
        err.message || "No se pudo guardar la plantilla. Comprueba permisos y conexión."
      );
    } finally {
      setSaving(false);
    }
  }, [organizationId, templateName, template, isEditMode, templateIdParam, templateType]);

  const insertVariable = useCallback((fullPath: string) => {
    templateEditorRef.current?.insertVariable(fullPath);
  }, []);

  if (!roleLoading && !p.contracts.canView) {
    return (
      <div className="max-w-4xl mx-auto">
        <CardContainer>
          <p className="text-slate-600">
            No tienes permiso para ver esta sección.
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

  if (!roleLoading && !canEditTemplates) {
    return (
      <div className="max-w-4xl mx-auto">
        <CardContainer>
          <p className="text-slate-600">
            Necesitas permiso para crear o editar contratos para usar el editor
            de plantillas.
          </p>
          <AppLink
            href={listPath}
            className="text-tuvia-primary hover:underline mt-2 inline-block"
          >
            {backLinkLabel}
          </AppLink>
        </CardContainer>
      </div>
    );
  }

  if (!organizationId) {
    return (
      <div className="max-w-4xl mx-auto">
        <CardContainer>
          <p className="text-slate-600">
            Debes pertenecer a una organización para usar el editor.
          </p>
        </CardContainer>
      </div>
    );
  }

  if (templateIdParam && loadingEditTemplate) {
    return (
      <div className="max-w-6xl mx-auto flex min-h-[50vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-10 w-10 animate-spin text-tuvia-primary" />
        <p className="text-sm text-slate-600">Cargando plantilla…</p>
      </div>
    );
  }

  if (templateIdParam && loadTemplateError) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <CardContainer>
          <p className="text-red-700 font-medium">No se pudo cargar la plantilla</p>
          <p className="text-sm text-slate-600 mt-2">{loadTemplateError}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <AppLink
              href={listPath}
              className="text-sm text-tuvia-primary hover:underline"
            >
              {backLinkLabel}
            </AppLink>
            <AppLink
              href={editorPath}
              className="text-sm text-tuvia-primary hover:underline"
            >
              Editor (nueva plantilla)
            </AppLink>
          </div>
        </CardContainer>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 relative">
      {toastMessage && (
        <div
          className="fixed bottom-6 right-6 z-[100] max-w-sm rounded-lg bg-emerald-800 px-4 py-3 text-sm text-white shadow-lg"
          role="status"
        >
          {toastMessage}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <FileText className="w-6 h-6 text-tuvia-primary" />
          <h1 className="text-xl font-semibold text-tuvia-dark">
            {pageTitle}
          </h1>
          {isEditMode && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
              Edición
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {isEditMode && (
            <AppLink
              href={editorPath}
              className="text-sm text-tuvia-primary hover:underline"
            >
              Nueva plantilla
            </AppLink>
          )}
          <AppLink
            href={listPath}
            className="text-sm text-tuvia-primary hover:underline"
          >
            {backLinkLabel}
          </AppLink>
        </div>
      </div>

      <p className="text-slate-600 text-sm">
        Edita el contenido con el editor visual; los placeholders como{" "}
        <code className="bg-slate-100 px-1 rounded text-xs">{`{{worker.name}}`}</code>{" "}
        se guardan en el HTML. La vista previa usa por defecto{" "}
        <strong>datos de ejemplo</strong>; opcionalmente puedes validar contra datos
        reales de obra y trabajador.
      </p>

      <div className="rounded-lg border border-slate-200 bg-slate-50/90 px-4 py-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3">
        <label className="inline-flex items-center gap-2.5 text-sm text-tuvia-dark cursor-pointer select-none">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 text-tuvia-primary focus:ring-tuvia-primary/30"
            checked={previewWithRealData}
            onChange={(e) => {
              const on = e.target.checked;
              setPreviewWithRealData(on);
              if (!on) {
                setProjectId("");
                setWorkerId("");
                setLiveHtml(null);
                setPreviewError(null);
                setPreviewMissing(null);
                setPreviewLoading(false);
              }
            }}
          />
          <span className="font-medium">Vista previa con datos reales</span>
        </label>
        <p className="text-xs text-slate-500 sm:max-w-xl sm:text-right">
          Solo si activas esta opción se pedirán obra y trabajador y se llamará a{" "}
          <code className="text-[11px] bg-white px-1 rounded border border-slate-200">
            POST /contracts/preview
          </code>{" "}
          (mismo motor que el PDF).
        </p>
      </div>

      <CardContainer className="!p-4">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3">
          <label className="flex flex-col gap-1 text-sm flex-1 min-w-[200px]">
            <span className="font-medium text-tuvia-dark">
              Nombre de la plantilla
            </span>
            <input
              type="text"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder="Ej. Contrato laboral por obra"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30"
              autoComplete="off"
            />
          </label>
          <PrimaryButton
            type="button"
            onClick={() => void handleSaveTemplate()}
            disabled={
              saving ||
              !templateName.trim() ||
              isTemplateEffectivelyEmpty(template) ||
              !canEditTemplates ||
              (isEditMode && loadingEditTemplate)
            }
            className="shrink-0"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
            ) : null}
            {isEditMode ? "Guardar cambios" : "Guardar plantilla"}
          </PrimaryButton>
        </div>
        {saveError && (
          <p className="mt-3 text-sm text-red-600" role="alert">
            {saveError}
          </p>
        )}
        {isEditMode && templateIdParam && (
          <div className="mt-2 min-h-[1.25rem]">
            {autoSaveText && (
              <p
                className={`text-xs ${
                  autoSaveText === "Guardado automáticamente"
                    ? "text-emerald-700 font-medium"
                    : autoSaveText === "Guardando…"
                      ? "text-slate-500"
                      : "text-slate-600"
                }`}
                role="status"
                aria-live="polite"
              >
                {autoSaveText}
              </p>
            )}
            {autoSaveError && (
              <p className="text-xs text-red-600 mt-1" role="alert">
                {autoSaveError}
              </p>
            )}
            {!p.contracts.canEdit && (
              <p className="text-xs text-amber-700 mt-1">
                El guardado automático requiere permiso de edición de contratos (
                <code className="text-[10px]">canEdit</code>).
              </p>
            )}
          </div>
        )}
        <p className="mt-2 text-xs text-slate-500">
          {isEditMode ? (
            <>
              Actualización en la organización (
              <code className="text-[11px] bg-slate-100 px-1 rounded">
                PATCH /contracts/templates/:id
              </code>
              ).
            </>
          ) : (
            <>
              Se guarda en la organización (
              <code className="text-[11px] bg-slate-100 px-1 rounded">
                POST /contracts/templates
              </code>
              ).
            </>
          )}{" "}
          {saveContextHint}
        </p>
      </CardContainer>

      {previewWithRealData && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-tuvia-dark">Obra (proyecto)</span>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              disabled={!canListProjects || loadingProjects}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30 disabled:opacity-50"
            >
              <option value="">
                {loadingProjects ? "Cargando obras…" : "— Selecciona obra —"}
              </option>
              {projects.map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.name}
                </option>
              ))}
            </select>
            {!canListProjects && (
              <span className="text-xs text-amber-700">
                Sin permiso para listar obras; no podrás usar vista previa con datos
                reales.
              </span>
            )}
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-tuvia-dark">Trabajador en la obra</span>
            <select
              value={workerId}
              onChange={(e) => setWorkerId(e.target.value)}
              disabled={!projectId || loadingWorkers}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30 disabled:opacity-50"
            >
              <option value="">
                {!projectId
                  ? "— Primero elige una obra —"
                  : loadingWorkers
                    ? "Cargando personal…"
                    : "— Selecciona trabajador —"}
              </option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-h-[480px]">
        <div className="flex flex-col gap-3 min-h-0">
          <label className="text-sm font-medium text-tuvia-dark">
            Plantilla (editor visual)
          </label>

          {hasMissingPreviewVars && previewMissing && (
            <div
              className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-amber-950"
              role="status"
              aria-live="polite"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="w-4 h-4 shrink-0 text-amber-700 mt-0.5"
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    Variables sin datos para la vista previa
                  </p>
                  <p className="text-xs text-amber-900/80 mt-0.5">
                    Completa datos en BD o quita estos placeholders del HTML.
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-1.5 list-none p-0">
                    {previewMissing.map((m, i) => (
                      <li
                        key={`${m}-${i}`}
                        className="rounded-md border border-amber-400/80 bg-amber-100/90 px-2 py-1 font-mono text-xs font-semibold text-amber-950 shadow-sm"
                      >
                        {`{{${m}}}`}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          <ContractTemplateRichEditor
            ref={templateEditorRef}
            value={template}
            onChange={setTemplate}
            hasWarning={hasMissingPreviewVars}
            placeholder="Escribe el contrato. Puedes usar negritas, listas y variables como {{worker.name}} o {{project.name}}."
            className="shadow-sm"
          />

          <ContractVariablesCatalogPanel
            variables={catalog?.variables ?? []}
            loading={loadingCatalog}
            error={catalogError}
            matchedKeys={matchedKeysInTemplate}
            onInsertKey={insertVariable}
            title="Variables del contrato"
            description="Mismo catálogo que en la subida de DOCX. Insertar coloca el placeholder en el cursor; copiar pone {{variable}} en el portapapeles."
            className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-3"
          />
        </div>

        <div className="flex flex-col gap-2 min-h-0">
          <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-tuvia-dark">
            <Eye className="w-4 h-4" />
            {previewWithRealData && workerId && projectId ? (
              <span>Vista previa (servidor — datos reales)</span>
            ) : (
              <span>Vista previa (datos de ejemplo)</span>
            )}
            {previewLoading &&
              previewWithRealData &&
              workerId &&
              projectId && (
              <Loader2 className="w-4 h-4 animate-spin text-tuvia-primary" />
            )}
          </div>
          {previewWithRealData &&
            workerId &&
            projectId &&
            previewError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              <p className="font-medium">{previewError}</p>
              {previewMissing && previewMissing.length > 0 && (
                <p className="mt-1 text-xs">
                  Faltan variables:{" "}
                  <code className="break-all">
                    {previewMissing.join(", ")}
                  </code>
                </p>
              )}
            </div>
          )}
          {previewWithRealData && (!workerId || !projectId) && (
            <p className="text-xs text-slate-500">
              Selecciona obra y trabajador para generar la vista previa con el mismo
              motor que el PDF.
            </p>
          )}
          <CardContainer className="relative flex-1 min-h-[280px] overflow-auto">
            {previewLoading &&
              previewWithRealData &&
              workerId &&
              projectId && (
              <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-white/70">
                <Loader2 className="w-8 h-8 animate-spin text-tuvia-primary" />
              </div>
            )}
            <div
              className="prose prose-sm max-w-none text-slate-800 contract-editor-preview"
              suppressHydrationWarning
              dangerouslySetInnerHTML={{
                __html: safePreviewHtml,
              }}
            />
          </CardContainer>
        </div>
      </div>
    </div>
  );
}
