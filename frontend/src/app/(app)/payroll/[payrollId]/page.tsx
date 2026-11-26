"use client";

import {
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
  type KeyboardEvent,
} from "react";
import { useParams } from "next/navigation";
import { AppLink } from "@/components/ui/AppLink";
import {
  ArrowLeft,
  Printer,
  FileText,
  Loader2,
  Sparkles,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { cn } from "@/lib/utils";
import { getApiOptions } from "@/lib/apiOptions";
import { useUserRole, usePermissions } from "@/hooks/useUserRole";
import { CardContainer } from "@/components/ui/CardContainer";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { PdfPreviewModal } from "@/components/PdfPreviewModal";
import { WorkerDocumentsModal } from "@/components/WorkerDocumentsModal";
import { PayrollItemNotesCell } from "@/components/payroll/PayrollItemNotesCell";
import {
  focusSelectInput,
  handlePayrollDetailGridKeyDown,
  setGridCellRef,
  type CellFocusPayload,
} from "@/lib/payrollGridNav";

/** Mismo ancho que en `/payroll`: usa todo el ancho del `main` sin `max-w-*` centrado. */
const PAYROLL_PAGE_SHELL =
  "w-full min-w-0 -mx-4 sm:-mx-6 px-2 md:px-4 xl:px-6 2xl:px-8 space-y-6";

const AUTOSAVE_DEBOUNCE_MS = 700;
const SAVED_CHECK_VISIBLE_MS = 1200;

type PayrollItem = {
  id: string;
  workerId: string;
  daysWorked: number;
  bonus: number | string;
  discount: number | string;
  infonavit: number | string;
  imss?: number | string;
  amount: number | string;
  notes?: string | null;
  worker: {
    id: string;
    name: string;
    position?: string;
    weeklySalary: number | string;
    rfc?: string | null;
    curp?: string | null;
    nss?: string | null;
    documents?: { type: string; url: string | null }[];
  } | null;
};

type Payroll = {
  id: string;
  projectId?: string;
  project?: { id: string; name: string };
  weekStart: string;
  weekEnd: string;
  totalAmount: number | string;
  status?: "draft" | "closed";
  items: PayrollItem[];
};

function formatMoney(value: number | string): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(Number(value));
}

function getPaidDays(daysWorked: number): number {
  return daysWorked === 6 ? 7 : daysWorked;
}

type OrgContractTemplate = {
  id: string;
  name: string;
};

type PayrollContractBulkResult = {
  successCount: number;
  skippedCount: number;
  failed: Array<{
    workerId: string;
    workerName: string;
    missing?: string[];
    message: string;
  }>;
};

function notesForApiPayload(notes: string): string | null {
  const t = notes.trim();
  return t === "" ? null : t;
}

function computeFinalAmount(
  weeklySalary: number,
  daysWorked: number,
  bonus: number,
  discount: number,
  infonavit: number,
  imss: number
): number {
  const dailyRate = weeklySalary / 7;
  const paidDays = getPaidDays(daysWorked);
  const baseAmount = dailyRate * paidDays;
  return baseAmount + bonus - discount - infonavit - imss;
}

export default function PayrollGridPage() {
  const params = useParams();
  const payrollId = params.payrollId as string;
  const { organizationId } = useUserRole();
  const { permissions: p } = usePermissions();
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const canBulkGenerateContracts = p.payroll.canEdit && p.contracts.canCreate;

  const [payroll, setPayroll] = useState<Payroll | null>(null);
  const [editedItems, setEditedItems] = useState<
    Map<
      string,
      {
        daysWorked: number;
        bonus: number;
        discount: number;
        infonavit: number;
        imss: number;
        notes: string;
        rfc: string;
        curp: string;
        nss: string;
      }
    >
  >(new Map());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [overrideWorkerData, setOverrideWorkerData] = useState(false);
  const [showReceiptsModal, setShowReceiptsModal] = useState(false);
  const [documentsModal, setDocumentsModal] = useState<{
    workerName: string;
    workerId?: string;
    documents: { type: string; url: string | null }[];
  } | null>(null);

  const [orgTemplates, setOrgTemplates] = useState<OrgContractTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [payrollContractTemplateId, setPayrollContractTemplateId] = useState("");
  const [generatingContracts, setGeneratingContracts] = useState(false);
  const [contractBulkResult, setContractBulkResult] =
    useState<PayrollContractBulkResult | null>(null);
  const [contractBulkError, setContractBulkError] = useState<string | null>(null);
  const [itemSaveUi, setItemSaveUi] = useState<
    Record<string, "idle" | "saving" | "saved">
  >({});
  const itemSaveGenRef = useRef(0);
  const itemSaveUiTimersRef = useRef<
    Record<string, ReturnType<typeof setTimeout>>
  >({});
  const [navFocus, setNavFocus] = useState<CellFocusPayload | null>(null);
  const onNavCellFocused = useCallback((p: CellFocusPayload) => {
    setNavFocus(p);
  }, []);

  const editedItemsRef = useRef(editedItems);
  editedItemsRef.current = editedItems;
  const overrideWorkerDataRef = useRef(overrideWorkerData);
  overrideWorkerDataRef.current = overrideWorkerData;
  const payrollStatusRef = useRef<Payroll | null>(null);
  const autoSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const detailGridRef = useRef<Record<string, HTMLElement | null>>({});

  const loadPayroll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.get<Payroll>(`/payroll/${payrollId}`, opts);
      setPayroll(data);
      const initial = new Map<
        string,
        {
          daysWorked: number;
          bonus: number;
          discount: number;
          infonavit: number;
          imss: number;
          notes: string;
          rfc: string;
          curp: string;
          nss: string;
        }
      >();
      for (const item of data.items ?? []) {
        initial.set(item.id, {
          daysWorked: item.daysWorked,
          bonus: Number(item.bonus ?? 0),
          discount: Number(item.discount ?? 0),
          infonavit: Number(item.infonavit ?? 0),
          imss: Number(item.imss ?? 0),
          notes: item.notes ?? "",
          rfc: String(item.worker?.rfc ?? ""),
          curp: String(item.worker?.curp ?? ""),
          nss: String(item.worker?.nss ?? ""),
        });
      }
      setEditedItems(initial);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar");
    } finally {
      setLoading(false);
    }
  }, [payrollId, opts]);

  useEffect(() => {
    loadPayroll();
  }, [loadPayroll]);

  useEffect(() => {
    return () => {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
        autoSaveTimeoutRef.current = null;
      }
      Object.values(itemSaveUiTimersRef.current).forEach(clearTimeout);
    };
  }, []);

  useEffect(() => {
    if (!organizationId || !canBulkGenerateContracts) {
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
  }, [organizationId, canBulkGenerateContracts]);

  const flushItemsSave = useCallback(
    async (showSuccessBanner: boolean) => {
      if (!payroll) return;
      const items = Array.from(editedItemsRef.current.entries()).map(
        ([payrollItemId, values]) => ({
          payrollItemId,
          daysWorked: values.daysWorked,
          bonus: values.bonus,
          discount: values.discount,
          infonavit: values.infonavit,
          imss: values.imss,
          notes: notesForApiPayload(values.notes),
          rfc: values.rfc,
          curp: values.curp,
          nss: values.nss,
        })
      );
      if (items.length === 0) return;
      const batchIds = items.map((i) => i.payrollItemId);
      const gen = (itemSaveGenRef.current += 1);
      setItemSaveUi((prev) => {
        const next = { ...prev };
        for (const id of batchIds) next[id] = "saving";
        return next;
      });
      setSaving(true);
      setError(null);
      if (showSuccessBanner) setSuccessMessage(null);
      try {
        await apiClient.patch(
          `/payroll/${payrollId}/items`,
          {
            items,
            overrideWorkerData: overrideWorkerDataRef.current,
          },
          opts
        );
        if (itemSaveGenRef.current !== gen) return;
        setItemSaveUi((prev) => {
          const next = { ...prev };
          for (const id of batchIds) next[id] = "saved";
          return next;
        });
        for (const id of batchIds) {
          if (itemSaveUiTimersRef.current[id]) {
            clearTimeout(itemSaveUiTimersRef.current[id]);
          }
          itemSaveUiTimersRef.current[id] = setTimeout(() => {
            setItemSaveUi((p) =>
              p[id] === "saved" ? { ...p, [id]: "idle" } : p
            );
            delete itemSaveUiTimersRef.current[id];
          }, SAVED_CHECK_VISIBLE_MS);
        }
        if (showSuccessBanner) {
          setSuccessMessage("Cambios guardados correctamente");
        }
        await loadPayroll();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al guardar");
        if (itemSaveGenRef.current === gen) {
          setItemSaveUi((prev) => {
            const next = { ...prev };
            for (const id of batchIds) next[id] = "idle";
            return next;
          });
        }
      } finally {
        setSaving(false);
      }
    },
    [payroll, payrollId, opts, loadPayroll]
  );

  const updateItem = useCallback(
    (
      itemId: string,
      field:
        | "daysWorked"
        | "bonus"
        | "discount"
        | "infonavit"
        | "imss"
        | "notes"
        | "rfc"
        | "curp"
        | "nss",
      value: number | string
    ) => {
      setEditedItems((prev) => {
        const next = new Map(prev);
        const current = next.get(itemId) ?? {
          daysWorked: 0,
          bonus: 0,
          discount: 0,
          infonavit: 0,
          imss: 0,
          notes: "",
          rfc: "",
          curp: "",
          nss: "",
        };
        next.set(itemId, { ...current, [field]: value });
        return next;
      });
      if (!payrollStatusRef.current || payrollStatusRef.current.status === "closed") {
        return;
      }
      if (!p.payroll.canEdit) return;
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
        autoSaveTimeoutRef.current = null;
      }
      autoSaveTimeoutRef.current = setTimeout(() => {
        autoSaveTimeoutRef.current = null;
        void flushItemsSave(false);
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    [p.payroll.canEdit, flushItemsSave]
  );

  const handleSave = async () => {
    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
      autoSaveTimeoutRef.current = null;
    }
    if (!payroll) return;
    await flushItemsSave(true);
  };

  const handleGenerateContractsFromPayroll = async () => {
    if (!payrollContractTemplateId) {
      setContractBulkError("Selecciona una plantilla de contrato.");
      return;
    }
    setGeneratingContracts(true);
    setContractBulkError(null);
    setContractBulkResult(null);
    try {
      const data = await apiClient.post<PayrollContractBulkResult>(
        `/payroll/${payrollId}/generate-contracts`,
        { templateId: payrollContractTemplateId },
        opts
      );
      setContractBulkResult(data);
    } catch (e) {
      const err = e as Error & { body?: { message?: string } };
      setContractBulkError(
        err.body && typeof err.body === "object" && err.body.message
          ? String(err.body.message)
          : err.message || "No se pudieron generar los contratos"
      );
    } finally {
      setGeneratingContracts(false);
    }
  };

  payrollStatusRef.current = payroll;

  if (loading) {
    return (
      <div className={PAYROLL_PAGE_SHELL}>
        <p className="text-tuvia-dark/60">Cargando nómina…</p>
      </div>
    );
  }

  if (error || !payroll) {
    return (
      <div className={PAYROLL_PAGE_SHELL}>
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error ?? "No se pudo cargar la nómina"}
        </div>
        <AppLink
          href="/payroll"
          className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver a nómina
        </AppLink>
      </div>
    );
  }

  const isClosed = payroll.status === "closed";
  const projectName = payroll.project?.name ?? "—";

  return (
    <div className={PAYROLL_PAGE_SHELL}>
      <AppLink
        href="/payroll"
        className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver
      </AppLink>

      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-xl font-semibold text-tuvia-dark inline-flex items-center gap-2 flex-wrap">
          Nómina — Editar items
          {saving && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden />
              Guardando…
            </span>
          )}
        </h1>
        <div className="flex flex-wrap items-center gap-2 justify-end">
          {canBulkGenerateContracts && payroll.items.length > 0 && (
            <div className="flex flex-wrap items-end gap-2 mr-auto sm:mr-0 sm:ml-0 w-full sm:w-auto order-last sm:order-none">
              <label className="flex flex-col gap-1 text-xs text-tuvia-dark/80 min-w-[min(100%,220px)]">
                <span className="font-medium">Plantilla</span>
                <select
                  value={payrollContractTemplateId}
                  onChange={(e) => setPayrollContractTemplateId(e.target.value)}
                  disabled={loadingTemplates || orgTemplates.length === 0}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-tuvia-dark focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30 disabled:opacity-50"
                >
                  <option value="">
                    {loadingTemplates
                      ? "Cargando…"
                      : orgTemplates.length === 0
                        ? "Sin plantillas (config. → contratos)"
                        : "— Elegir plantilla —"}
                  </option>
                  {orgTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => void handleGenerateContractsFromPayroll()}
                disabled={
                  generatingContracts ||
                  !payrollContractTemplateId ||
                  orgTemplates.length === 0
                }
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-tuvia-primary/40 bg-tuvia-primary/10 px-4 py-2.5 text-sm font-medium text-tuvia-primary hover:bg-tuvia-primary/15 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {generatingContracts ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden />
                ) : (
                  <Sparkles className="w-4 h-4 shrink-0" aria-hidden />
                )}
                {generatingContracts ? "Generando…" : "Generar contratos"}
              </button>
            </div>
          )}
          {payroll.status === "closed" && (
            <button
              type="button"
              onClick={() => setShowReceiptsModal(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <Printer className="w-4 h-4" />
              Imprimir recibos
            </button>
          )}
          {payroll.status && (
            <span
              className={`text-xs px-2 py-0.5 rounded ${
                isClosed ? "bg-slate-200 text-slate-700" : "bg-amber-100 text-amber-800"
              }`}
            >
              {isClosed ? "Cerrada" : "Borrador"}
            </span>
          )}
          {!isClosed && (
            <PrimaryButton onClick={handleSave} disabled={saving}>
              {saving ? "Guardando…" : "Guardar cambios"}
            </PrimaryButton>
          )}
        </div>
      </div>

      {successMessage && (
        <div className="p-4 rounded-lg bg-green-50 border border-green-200 text-green-700 text-sm">
          {successMessage}
        </div>
      )}

      {contractBulkError && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden />
          <span>{contractBulkError}</span>
        </div>
      )}

      {contractBulkResult && (
        <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/80 text-sm space-y-2">
          <p className="font-semibold text-tuvia-dark">Resultado — generación de contratos</p>
          <ul className="space-y-1 text-tuvia-dark/90">
            <li>
              <strong className="text-green-700">Generados:</strong>{" "}
              {contractBulkResult.successCount}
            </li>
            <li>
              <strong className="text-slate-600">Omitidos (ya existían para esta obra y plantilla):</strong>{" "}
              {contractBulkResult.skippedCount}
            </li>
          </ul>
          {contractBulkResult.failed.length > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-200">
              <p className="font-medium text-amber-900 mb-2">
                Fallidos ({contractBulkResult.failed.length}) — variables u otros errores
              </p>
              <ul className="list-disc list-inside space-y-2 text-tuvia-dark/85">
                {contractBulkResult.failed.map((f) => (
                  <li key={f.workerId}>
                    <span className="font-medium">{f.workerName}</span>
                    {f.missing && f.missing.length > 0 ? (
                      <span className="block text-xs mt-0.5 text-amber-900/90">
                        Faltan: {f.missing.join(", ")}
                      </span>
                    ) : (
                      <span className="block text-xs mt-0.5">{f.message}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {!isClosed && (
        <label className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-tuvia-dark max-w-3xl">
          <input
            type="checkbox"
            checked={overrideWorkerData}
            onChange={(e) => setOverrideWorkerData(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-slate-300"
          />
          <span>
            <strong>Actualizar RFC, CURP y NSS en la ficha del trabajador.</strong>{" "}
            Solo con esta opción marcada se guardan en el expediente y se deja registro
            de auditoría. Si no la marcas, al guardar esos campos no se aplican al trabajador.
          </span>
        </label>
      )}

      <CardContainer className="w-full min-w-0">
        <div className="w-full min-w-0 overflow-x-auto">
          <div className="inline-block min-w-full">
            <table
              className="w-max min-w-full text-sm border-collapse table-fixed"
              onFocusCapture={(e) => {
                const t = e.target as HTMLElement;
                if (t.dataset?.navCol == null) return;
                setNavFocus({
                  gridId: t.dataset.navGrid ?? "",
                  row: Number(t.dataset.navRow),
                  col: Number(t.dataset.navCol),
                });
              }}
              onBlurCapture={(e) => {
                const n = e.relatedTarget as Node | null;
                if (n && (e.currentTarget as HTMLElement).contains(n)) return;
                setNavFocus(null);
              }}
            >
              <colgroup>
                <col className="w-56" />
                <col className="w-40" />
                <col className="w-20" />
                <col className="w-28" />
                <col className="w-28" />
                <col className="w-28" />
                <col className="w-28" />
                <col className="w-56" />
                <col className="w-28" />
              </colgroup>
            <thead className="sticky top-0 z-20 border-b border-slate-200 bg-white shadow-sm">
              <tr>
                <th className="px-2 py-1 text-left font-medium text-tuvia-dark whitespace-nowrap">
                  Trabajador
                </th>
                <th className="px-2 py-1 text-left font-medium text-tuvia-dark whitespace-nowrap">
                  Obra
                </th>
                <th className="px-2 py-1 text-right font-medium text-tuvia-dark whitespace-nowrap">
                  Días trabajados
                </th>
                <th className="px-2 py-1 text-right font-medium text-tuvia-dark whitespace-nowrap">Bono</th>
                <th className="px-2 py-1 text-right font-medium text-tuvia-dark whitespace-nowrap">
                  Descuento
                </th>
                <th className="px-2 py-1 text-right font-medium text-tuvia-dark whitespace-nowrap">
                  INFONAVIT
                </th>
                <th className="px-2 py-1 text-right font-medium text-tuvia-dark whitespace-nowrap">
                  IMSS
                </th>
                <th className="px-2 py-1 text-left font-medium text-tuvia-dark whitespace-nowrap">
                  Comentarios
                </th>
                <th className="px-2 py-1 text-right font-medium text-tuvia-dark whitespace-nowrap">
                  Monto final
                </th>
              </tr>
            </thead>
            <tbody>
              {payroll.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-2 py-8 text-center align-middle text-tuvia-dark/60"
                  >
                    No hay registros en esta nómina
                  </td>
                </tr>
              ) : (
                payroll.items.map((item, rowIndex) => {
                  const edits = editedItems.get(item.id) ?? {
                    daysWorked: item.daysWorked,
                    bonus: Number(item.bonus ?? 0),
                    discount: Number(item.discount ?? 0),
                    infonavit: Number(item.infonavit ?? 0),
                    imss: Number(item.imss ?? 0),
                    notes: item.notes ?? "",
                    rfc: String(item.worker?.rfc ?? ""),
                    curp: String(item.worker?.curp ?? ""),
                    nss: String(item.worker?.nss ?? ""),
                  };
                  const weeklySalary = Number(item.worker?.weeklySalary ?? 0);
                  const finalAmount = computeFinalAmount(
                    weeklySalary,
                    edits.daysWorked,
                    edits.bonus,
                    edits.discount,
                    edits.infonavit,
                    edits.imss
                  );
                  const legalState = isClosed
                    ? "border-slate-200 bg-slate-50 text-slate-600 cursor-not-allowed"
                    : "border-slate-200 bg-white";
                  const numberState = isClosed
                    ? "border-slate-200 bg-slate-50 text-slate-600 cursor-not-allowed"
                    : "border-slate-200 bg-white";
                  const numInput = `w-full text-sm text-right tabular-nums box-border rounded border px-1 py-0.5 ${numberState}`;
                  const rfcCurpNss = `w-full text-sm box-border rounded border px-1 py-0.5 text-left ${legalState}`;
                  const gref = (col: number) => (el: HTMLElement | null) => {
                    setGridCellRef(detailGridRef, payrollId, rowIndex, col, el);
                  };
                  const gridKeyNav = !isClosed
                    ? (col: number) => (e: KeyboardEvent) =>
                        handlePayrollDetailGridKeyDown(e, {
                          gridId: payrollId,
                          row: rowIndex,
                          col,
                          totalRows: payroll.items.length,
                          store: detailGridRef,
                          onCellFocused: onNavCellFocused,
                        })
                    : undefined;
                  const rowSave = itemSaveUi[item.id] ?? "idle";
                  const rowNavActive =
                    navFocus?.gridId === payrollId && navFocus?.row === rowIndex;
                  const tCell = (g: number) =>
                    rowNavActive && navFocus?.col === g
                      ? "ring-1 ring-tuvia-primary/40 ring-inset bg-slate-50/25 rounded-sm"
                      : "";
                  const tCellBlockStart =
                    rowNavActive &&
                    navFocus != null &&
                    navFocus.col >= 0 &&
                    navFocus.col <= 3
                      ? "ring-1 ring-tuvia-primary/40 ring-inset bg-slate-50/25 rounded-sm"
                      : "";
                  return (
                    <tr
                      key={item.id}
                      className={cn(
                        "border-b border-slate-100 last:border-0 hover:bg-slate-50",
                        rowNavActive && "bg-slate-100/30"
                      )}
                    >
                      <td
                        className={cn(
                          "px-2 py-1 align-middle text-left text-tuvia-dark bg-slate-50",
                          tCellBlockStart
                        )}
                      >
                        <div className="flex items-start gap-1.5">
                          <span
                            className="inline-flex h-3.5 w-4 shrink-0 items-center justify-center pt-0.5 transition-transform duration-300 ease-out will-change-transform"
                            title={
                              rowSave === "saving"
                                ? "Guardando fila…"
                                : rowSave === "saved"
                                  ? "Guardado"
                                  : undefined
                            }
                            aria-hidden
                          >
                            {rowSave === "saving" ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                            ) : rowSave === "saved" ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 transition-opacity duration-500 ease-in-out" />
                            ) : (
                              <span className="mt-0.5 block h-1.5 w-1.5 rounded-full bg-slate-300 transition-opacity duration-500 ease-in-out" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium leading-tight">
                          {item.worker?.name ?? "—"}
                        </div>
                        <div className="mt-0.5 space-y-0.5">
                          <input
                            type="text"
                            ref={gref(0)}
                            data-nav-col={0}
                            data-nav-row={rowIndex}
                            data-nav-grid={payrollId}
                            placeholder="RFC"
                            value={edits.rfc}
                            onChange={(e) =>
                              updateItem(item.id, "rfc", e.target.value)
                            }
                            onFocus={!isClosed ? focusSelectInput : undefined}
                            onKeyDown={gridKeyNav?.(0)}
                            disabled={isClosed}
                            className={`${rfcCurpNss} uppercase`}
                          />
                          <input
                            type="text"
                            ref={gref(1)}
                            data-nav-col={1}
                            data-nav-row={rowIndex}
                            data-nav-grid={payrollId}
                            placeholder="CURP"
                            value={edits.curp}
                            onChange={(e) =>
                              updateItem(item.id, "curp", e.target.value)
                            }
                            onFocus={!isClosed ? focusSelectInput : undefined}
                            onKeyDown={gridKeyNav?.(1)}
                            disabled={isClosed}
                            className={`${rfcCurpNss} uppercase`}
                          />
                          <input
                            type="text"
                            ref={gref(2)}
                            data-nav-col={2}
                            data-nav-row={rowIndex}
                            data-nav-grid={payrollId}
                            placeholder="NSS"
                            value={edits.nss}
                            onChange={(e) =>
                              updateItem(item.id, "nss", e.target.value)
                            }
                            onFocus={!isClosed ? focusSelectInput : undefined}
                            onKeyDown={gridKeyNav?.(2)}
                            disabled={isClosed}
                            className={rfcCurpNss}
                          />
                        </div>
                        <button
                          type="button"
                          ref={gref(3)}
                          data-nav-col={3}
                          data-nav-row={rowIndex}
                          data-nav-grid={payrollId}
                          onKeyDown={gridKeyNav?.(3)}
                          onClick={() =>
                            setDocumentsModal({
                              workerName: item.worker?.name ?? "—",
                              workerId: item.worker?.id ?? item.workerId,
                              documents: item.worker?.documents ?? [],
                            })
                          }
                          className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-tuvia-primary hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Ver documentos
                        </button>
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-1 align-middle text-left text-tuvia-dark bg-slate-50">
                        {projectName}
                      </td>
                      <td className={cn("px-2 py-1 align-middle bg-white", tCell(4))}>
                        <input
                          type="number"
                          ref={gref(4)}
                          data-nav-col={4}
                          data-nav-row={rowIndex}
                          data-nav-grid={payrollId}
                          min={0}
                          max={7}
                          value={edits.daysWorked}
                          onChange={(e) =>
                            updateItem(
                              item.id,
                              "daysWorked",
                              Math.max(0, Math.min(7, Number(e.target.value) || 0))
                            )
                          }
                          onFocus={!isClosed ? focusSelectInput : undefined}
                          onKeyDown={gridKeyNav?.(4)}
                          disabled={isClosed}
                          className={numInput}
                        />
                      </td>
                      <td className={cn("px-2 py-1 align-middle bg-white", tCell(5))}>
                        <input
                          type="number"
                          ref={gref(5)}
                          data-nav-col={5}
                          data-nav-row={rowIndex}
                          data-nav-grid={payrollId}
                          min={0}
                          step={0.01}
                          value={edits.bonus}
                          onChange={(e) =>
                            updateItem(
                              item.id,
                              "bonus",
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          onFocus={!isClosed ? focusSelectInput : undefined}
                          onKeyDown={gridKeyNav?.(5)}
                          disabled={isClosed}
                          className={numInput}
                        />
                      </td>
                      <td className={cn("px-2 py-1 align-middle bg-white", tCell(6))}>
                        <input
                          type="number"
                          ref={gref(6)}
                          data-nav-col={6}
                          data-nav-row={rowIndex}
                          data-nav-grid={payrollId}
                          min={0}
                          step={0.01}
                          value={edits.discount}
                          onChange={(e) =>
                            updateItem(
                              item.id,
                              "discount",
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          onFocus={!isClosed ? focusSelectInput : undefined}
                          onKeyDown={gridKeyNav?.(6)}
                          disabled={isClosed}
                          className={numInput}
                        />
                      </td>
                      <td className={cn("px-2 py-1 align-middle bg-white", tCell(7))}>
                        <input
                          type="number"
                          ref={gref(7)}
                          data-nav-col={7}
                          data-nav-row={rowIndex}
                          data-nav-grid={payrollId}
                          min={0}
                          step={0.01}
                          value={edits.infonavit}
                          onChange={(e) =>
                            updateItem(
                              item.id,
                              "infonavit",
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          onFocus={!isClosed ? focusSelectInput : undefined}
                          onKeyDown={gridKeyNav?.(7)}
                          disabled={isClosed}
                          className={numInput}
                        />
                      </td>
                      <td className={cn("px-2 py-1 align-middle bg-white", tCell(8))}>
                        <input
                          type="number"
                          ref={gref(8)}
                          data-nav-col={8}
                          data-nav-row={rowIndex}
                          data-nav-grid={payrollId}
                          min={0}
                          step={0.01}
                          value={edits.imss}
                          onChange={(e) =>
                            updateItem(
                              item.id,
                              "imss",
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          onFocus={!isClosed ? focusSelectInput : undefined}
                          onKeyDown={gridKeyNav?.(8)}
                          disabled={isClosed}
                          className={numInput}
                        />
                      </td>
                      <td
                        className={cn(
                          "px-2 py-1 align-middle bg-white text-left",
                          tCell(9)
                        )}
                      >
                        <PayrollItemNotesCell
                          value={edits.notes}
                          disabled={isClosed}
                          onChange={(next) => updateItem(item.id, "notes", next)}
                          actionButtonRef={gref(9)}
                          onActionButtonKeyDown={gridKeyNav?.(9)}
                          navData={{
                            col: 9,
                            row: rowIndex,
                            gridId: payrollId,
                          }}
                        />
                      </td>
                      <td className="px-2 py-1 align-middle text-right text-sm font-medium text-tuvia-dark bg-slate-100 tabular-nums">
                        {formatMoney(finalAmount)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
        </div>
      </CardContainer>

      {showReceiptsModal && (
        <PdfPreviewModal
          payrollId={payrollId}
          title={`Recibos — ${projectName}`}
          onClose={() => setShowReceiptsModal(false)}
        />
      )}
      {documentsModal && (
        <WorkerDocumentsModal
          workerName={documentsModal.workerName}
          documents={documentsModal.documents}
          workerId={documentsModal.workerId}
          organizationId={organizationId}
          onDocumentUploaded={loadPayroll}
          canUpload={p.workers.canEdit}
          onClose={() => setDocumentsModal(null)}
        />
      )}
    </div>
  );
}
