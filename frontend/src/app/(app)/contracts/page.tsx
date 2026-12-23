"use client";

import { useState, useMemo } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { ContractCard } from "@/components/ui/ContractCard";
import { FileText, X } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { useUserRole } from "@/hooks/useUserRole";
import { openStoragePdfInNewTab } from "@/lib/storagePdfUrl";
import { queryKeys, useContractsListQuery } from "@/hooks/apiQueries";
import { QueryListRefreshHint } from "@/components/ui/QueryListRefreshHint";
import { useAppToast } from "@/components/ui/AppToastProvider";

type Contract = {
  id?: string;
  contractId: string;
  contractType: string;
  formData: Record<string, unknown>;
  pdfPath?: string | null;
  createdAt: string;
};

function formDataToEditable(fd: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(fd)) {
    if (v == null) out[k] = "";
    else if (typeof v === "string") out[k] = v;
    else if (typeof v === "number" || typeof v === "boolean") out[k] = String(v);
    else if (Array.isArray(v)) out[k] = v.join(", ");
    else out[k] = JSON.stringify(v);
  }
  return out;
}

/** Convierte campos editados al body de regenerate (selected_clause_codes como array) */
function editableToFormPayload(ed: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(ed)) {
    if (k === "selected_clause_codes") {
      out[k] = v
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      continue;
    }
    out[k] = v;
  }
  return out;
}

type RegenerateResponse = {
  message?: string;
  validation_error?: boolean;
  missing?: string[];
  contract?: {
    id: string;
    contractId: string;
    contractType: string;
    formData: Record<string, unknown>;
    pdfPath: string | null;
    createdAt: string;
  };
};

export default function ContractsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useAppToast();
  const { organizationId } = useUserRole();
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const {
    data,
    isPending: listPending,
    isRefetching: listRefetching,
    isError,
    error: queryError,
  } = useContractsListQuery(organizationId);
  const contracts: Contract[] = (data?.contracts as Contract[] | undefined) ?? [];

  const [error, setError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [editContract, setEditContract] = useState<Contract | null>(null);
  const [editFields, setEditFields] = useState<Record<string, string>>({});

  const listError = isError
    ? (queryError instanceof Error ? queryError.message : "Error al cargar contratos")
    : null;
  const loading = listPending;

  const openEditModal = (contract: Contract) => {
    setEditContract(contract);
    setEditFields(formDataToEditable(contract.formData ?? {}));
    setError(null);
  };

  const regenerateMutation = useMutation({
    mutationKey: ["app", "contracts", "regenerate"],
    mutationFn: async (vars: {
      contractKey: string;
      formPayload: Record<string, unknown>;
    }) => {
      const { contractKey, formPayload } = vars;
      const res = await apiClient.raw(
        `/contracts/regenerate/${contractKey}`,
        {
          method: "POST",
          body: JSON.stringify({ formData: formPayload }),
        },
        opts
      );
      const payload = (await res.json().catch(() => ({}))) as RegenerateResponse;
      if (!res.ok) {
        const msg = (payload as { message?: string }).message;
        throw new Error(msg || `Error ${res.status}`);
      }
      if (payload.validation_error) {
        const miss = Array.isArray(payload.missing) ? payload.missing.join(", ") : "";
        throw new Error(
          `Faltan datos requeridos${miss ? `: ${miss}` : ""}.`
        );
      }
      return payload;
    },
    onMutate: async (vars) => {
      if (!organizationId) return;
      const listKey = queryKeys.contracts(organizationId);
      await queryClient.cancelQueries({ queryKey: listKey, exact: true });
      const previous = queryClient.getQueryData(listKey);
      const { contractKey, formPayload } = vars;
      queryClient.setQueryData(listKey, (old) => {
        const list = (old as { contracts: Contract[] } | undefined)?.contracts ?? [];
        return {
          contracts: list.map((c) => {
            const k = c.id ?? c.contractId;
            if (k !== contractKey) return c;
            return {
              ...c,
              formData: { ...c.formData, ...formPayload } as Record<string, unknown>,
              createdAt: new Date().toISOString(),
            };
          }),
        };
      });
      return { previous } as { previous: unknown };
    },
    onError: (e, _vars, context) => {
      if (organizationId && context?.previous !== undefined) {
        queryClient.setQueryData(
          queryKeys.contracts(organizationId),
          context.previous as { contracts: Contract[] }
        );
      }
      const hadSnapshot = context?.previous !== undefined;
      showToast({
        variant: "error",
        title: "No se pudo regenerar el contrato",
        description: e instanceof Error ? e.message : undefined,
        wasRollback: hadSnapshot,
      });
    },
    onSuccess: async (data, variables) => {
      if (!organizationId) return;
      const listKey = queryKeys.contracts(organizationId);
      if (data.contract) {
        const newC = data.contract;
        const oldKey = variables.contractKey;
        queryClient.setQueryData(listKey, (old) => {
          const list = (old as { contracts: Contract[] } | undefined)?.contracts ?? [];
          const withoutOld = list.filter(
            (c) => (c.id ?? c.contractId) !== oldKey
          );
          const newKey = newC.id ?? newC.contractId;
          const dedup = withoutOld.filter(
            (c) => (c.id ?? c.contractId) !== newKey
          );
          return { contracts: [newC as Contract, ...dedup] };
        });
        showToast({ variant: "success", title: "Contrato regenerado" });
      } else {
        await queryClient.invalidateQueries({
          queryKey: listKey,
          exact: true,
        });
        showToast({ variant: "success", title: "Contrato actualizado" });
      }
      setEditContract(null);
      setEditFields({});
      if (data.contract?.pdfPath) {
        await openStoragePdfInNewTab(data.contract.pdfPath, organizationId, {
          automatic: true,
        });
      }
    },
  });

  const closeEditModal = () => {
    if (regenerateMutation.isPending) return;
    setEditContract(null);
    setEditFields({});
  };

  const handleRegenerate = () => {
    if (!editContract) return;
    const contractKey = editContract.id ?? editContract.contractId;
    setError(null);
    regenerateMutation.mutate({
      contractKey,
      formPayload: editableToFormPayload(editFields),
    });
  };

  const handleDownload = async (contract: Contract) => {
    setDownloadingId(contract.contractId);
    setError(null);
    try {
      if (contract.pdfPath) {
        await openStoragePdfInNewTab(contract.pdfPath, organizationId);
        return;
      }
      const data = Object.fromEntries(
        Object.entries(contract.formData as Record<string, unknown>).map(
          ([k, v]) => [k, v != null ? String(v) : ""]
        )
      );
      const res = await apiClient.raw("/contracts/generate", {
        method: "POST",
        body: JSON.stringify({
          contract_type: contract.contractType,
          data,
        }),
      }, opts);

      console.log("PDF response debug:", {
        status: res.status,
        ok: res.ok,
        contentType: res.headers.get("content-type"),
      });

      if (!res.ok) {
        let errorMessage = `Error ${res.status}`;
        try {
          const err = (await res.json()) as { message?: string; error?: string };
          errorMessage = err?.message || err?.error || errorMessage;
        } catch {
          /* ignore */
        }
        console.error("Error descargando contrato:", errorMessage);
        setError(errorMessage);
        return;
      }

      const blob = await res.blob();
      if (blob.type !== "application/pdf") {
        console.error("Respuesta no es PDF:", blob.type);
        setError("La respuesta del servidor no es un PDF válido");
        return;
      }

      const contractId = res.headers.get("X-Contract-Id");
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = contractId ? `${contractId}.pdf` : "contrato.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al descargar");
    } finally {
      setDownloadingId(null);
    }
  };

  const sortedEditKeys = Object.keys(editFields).sort((a, b) =>
    a.localeCompare(b, "es")
  );

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-2 mb-6">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-xl font-semibold text-tuvia-dark">
            Mis contratos
          </h1>
          <QueryListRefreshHint show={listRefetching} />
        </div>
        <AppLink
          href="/dashboard"
          className="text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          ← Volver al dashboard
        </AppLink>
      </div>

      {(listError || (error && !editContract)) && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          {error || listError}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <p className="text-slate-500">Cargando contratos…</p>
        </div>
      ) : contracts.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center shadow-sm">
          <div className="inline-flex p-4 rounded-xl bg-slate-100 mb-4">
            <FileText className="w-8 h-8 text-slate-400" />
          </div>
          <p className="text-slate-600 mb-4">
            No hay contratos generados aún.
          </p>
          <AppLink
            href="/dashboard"
            className="inline-flex items-center px-4 py-2.5 bg-tuvia-primary text-white text-sm font-medium rounded-lg hover:bg-tuvia-primary/90"
          >
            Crear primer contrato
          </AppLink>
        </div>
      ) : (
        <div className="space-y-3">
          {contracts.map((contract) => (
            <ContractCard
              key={contract.contractId}
              contractId={contract.contractId}
              contractType={contract.contractType}
              createdAt={contract.createdAt}
              onDownload={() => handleDownload(contract)}
              onEdit={() => openEditModal(contract)}
              downloading={downloadingId === contract.contractId}
            />
          ))}
        </div>
      )}

      {editContract && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-contract-title"
        >
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between gap-3 p-4 border-b border-slate-200">
              <h2
                id="edit-contract-title"
                className="text-lg font-semibold text-tuvia-dark"
              >
                Editar y generar nuevo contrato
              </h2>
              <button
                type="button"
                onClick={closeEditModal}
                disabled={regenerateMutation.isPending}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-4">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                  {error}
                </div>
              )}
              <div className="rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm p-3">
                <p className="font-medium">Importante</p>
                <p className="mt-1">
                  Se generará un <strong>nuevo contrato</strong> (nuevo folio y
                  PDF). El contrato anterior <strong>no se modifica</strong> y
                  seguirá en tu historial.
                </p>
              </div>

              <p className="text-sm text-slate-600">
                Ajusta los datos del formulario y guarda. Puedes abrir el PDF
                nuevo al finalizar.
              </p>

              <div className="space-y-3">
                {sortedEditKeys.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No hay campos en formData. Guarda para duplicar el contrato
                    con los mismos datos.
                  </p>
                ) : (
                  sortedEditKeys.map((key) => (
                    <label key={key} className="block">
                      <span className="text-xs font-medium text-slate-600 uppercase tracking-wide">
                        {key}
                        {key === "selected_clause_codes" && (
                          <span className="font-normal text-slate-500 normal-case">
                            {" "}
                            (códigos separados por coma)
                          </span>
                        )}
                      </span>
                      <input
                        type="text"
                        value={editFields[key] ?? ""}
                        onChange={(e) => {
                          setError(null);
                          setEditFields((prev) => ({
                            ...prev,
                            [key]: e.target.value,
                          }));
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                        disabled={regenerateMutation.isPending}
                      />
                    </label>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={closeEditModal}
                disabled={regenerateMutation.isPending}
                className="px-4 py-2 text-sm font-medium text-slate-700 rounded-lg hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleRegenerate()}
                disabled={regenerateMutation.isPending}
                className="px-4 py-2 text-sm font-medium text-white bg-tuvia-primary rounded-lg hover:bg-tuvia-primary/90 disabled:opacity-50"
              >
                {regenerateMutation.isPending ? "Generando…" : "Guardar y generar nuevo"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
