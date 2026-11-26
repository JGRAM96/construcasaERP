"use client";

import { useEffect, useState, useCallback } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { toWeekStartParam } from "@/lib/utils";
import { PrimaryButton } from "@/components/ui/PrimaryButton";

type ContractWarningsResponse = {
  workers: Array<{
    workerId: string;
    workerName: string;
    issues: string[];
  }>;
  issueCount: number;
  staleDays: number;
};

type OrgContractTemplate = { id: string; name: string };

type ApiOptions = { organizationId?: string };

type Props = {
  projectId: string;
  weekStart: string;
  apiOptions: ApiOptions;
  /** Ver advertencias y GET contract-warnings */
  canViewWarnings: boolean;
  /** POST ensure-contracts + plantillas */
  canAutoGenerate: boolean;
};

export function PayrollContractPrecheck({
  projectId,
  weekStart,
  apiOptions,
  canViewWarnings,
  canAutoGenerate,
}: Props) {
  const [warnings, setWarnings] = useState<ContractWarningsResponse | null>(null);
  const [loadingWarnings, setLoadingWarnings] = useState(false);
  const [templates, setTemplates] = useState<OrgContractTemplate[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [ensuring, setEnsuring] = useState(false);
  const [ensureMessage, setEnsureMessage] = useState<string | null>(null);

  const weekParam = toWeekStartParam(weekStart);

  const loadWarnings = useCallback(async () => {
    if (!projectId || !weekParam || !canViewWarnings) {
      setWarnings(null);
      return;
    }
    setLoadingWarnings(true);
    try {
      const data = await apiClient.get<ContractWarningsResponse>(
        `/projects/${projectId}/payroll/contract-warnings?weekStart=${encodeURIComponent(weekParam)}`,
        apiOptions
      );
      setWarnings(data);
    } catch {
      setWarnings(null);
    } finally {
      setLoadingWarnings(false);
    }
  }, [projectId, weekParam, canViewWarnings, apiOptions]);

  useEffect(() => {
    void loadWarnings();
  }, [loadWarnings]);

  useEffect(() => {
    if (!canAutoGenerate || !apiOptions.organizationId) {
      setTemplates([]);
      setTemplateId("");
      return;
    }
    let cancelled = false;
    setLoadingTemplates(true);
    (async () => {
      try {
        const data = await apiClient.get<{ templates: OrgContractTemplate[] }>(
          "/contracts/templates?type=contract",
          apiOptions
        );
        const list = data.templates ?? [];
        if (!cancelled) {
          setTemplates(list);
          setTemplateId((prev) => {
            if (prev && list.some((t) => t.id === prev)) return prev;
            return list[0]?.id ?? "";
          });
        }
      } catch {
        if (!cancelled) {
          setTemplates([]);
          setTemplateId("");
        }
      } finally {
        if (!cancelled) setLoadingTemplates(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canAutoGenerate, apiOptions]);

  const handleEnsureContracts = async () => {
    if (!templateId || !projectId) return;
    setEnsuring(true);
    setEnsureMessage(null);
    try {
      const result = await apiClient.post<{
        successCount: number;
        skippedCount: number;
        failed: Array<{ workerName: string; message: string }>;
      }>(
        `/projects/${projectId}/payroll/ensure-contracts`,
        { weekStart: weekParam, templateId },
        apiOptions
      );
      const parts = [
        `${result.successCount} generados`,
        result.skippedCount > 0 ? `${result.skippedCount} omitidos (ya existían)` : null,
        result.failed?.length
          ? `${result.failed.length} con error (revisa datos/plantilla)`
          : null,
      ].filter(Boolean);
      setEnsureMessage(parts.join(" · "));
      await loadWarnings();
    } catch (e) {
      setEnsureMessage(e instanceof Error ? e.message : "Error al generar contratos");
    } finally {
      setEnsuring(false);
    }
  };

  if (!canViewWarnings || !projectId) return null;

  if (loadingWarnings && !warnings) {
    return (
      <div className="flex items-center gap-2 text-sm text-tuvia-dark/60 py-2">
        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden />
        Revisando contratos…
      </div>
    );
  }

  if (!warnings || warnings.issueCount === 0) return null;

  const headline =
    warnings.issueCount === 1
      ? "1 trabajador requiere contrato actualizado"
      : `${warnings.issueCount} trabajadores requieren contrato actualizado`;

  return (
    <div
      className="rounded-lg border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-950"
      role="status"
    >
      <div className="flex gap-2 items-start">
        <AlertTriangle className="w-5 h-5 shrink-0 text-amber-700 mt-0.5" aria-hidden />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="font-medium text-amber-950">{headline}</p>
          <p className="text-amber-900/85 text-xs leading-relaxed">
            Sin contrato con PDF o con antigüedad mayor a {warnings.staleDays} días (según último
            registro). Puedes generar la nómina igualmente; esto es solo una advertencia.
          </p>
          {canAutoGenerate && (
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-2 pt-1">
              <div className="min-w-[12rem] flex-1">
                <label className="block text-xs font-medium text-amber-900/80 mb-1">
                  Plantilla
                </label>
                <select
                  value={templateId}
                  onChange={(e) => setTemplateId(e.target.value)}
                  disabled={loadingTemplates || templates.length === 0}
                  className="w-full rounded-lg border border-amber-200/80 bg-white px-3 py-2 text-sm text-tuvia-dark"
                >
                  {templates.length === 0 ? (
                    <option value="">Sin plantillas (config. → contratos)</option>
                  ) : (
                    templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <PrimaryButton
                type="button"
                onClick={() => void handleEnsureContracts()}
                disabled={ensuring || !templateId || templates.length === 0}
                className="w-full sm:w-auto shrink-0"
              >
                {ensuring ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
                    Generando…
                  </>
                ) : (
                  "Generar contratos automáticamente"
                )}
              </PrimaryButton>
            </div>
          )}
          {ensureMessage && (
            <p className="text-xs text-amber-900/90 pt-1">{ensureMessage}</p>
          )}
        </div>
      </div>
    </div>
  );
}
