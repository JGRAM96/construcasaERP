"use client";

import {
  useEffect,
  useLayoutEffect,
  useState,
  useCallback,
  useRef,
  useMemo,
  type KeyboardEvent,
} from "react";
import { AppLink } from "@/components/ui/AppLink";
import {
  ArrowLeft,
  Plus,
  History,
  Printer,
  ChevronDown,
  ChevronRight,
  FileText,
  FileCheck,
  FileSignature,
  Link2,
  Pencil,
  Download,
  ExternalLink,
  CheckCircle2,
  Loader2,
  ClipboardList,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { cn } from "@/lib/utils";
import { getApiOptions } from "@/lib/apiOptions";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { PdfPreviewModal } from "@/components/PdfPreviewModal";
import { WorkerDocumentsModal } from "@/components/WorkerDocumentsModal";
import {
  ContractGenerationModal,
  type ContractSavedPayload,
} from "@/components/ContractGenerationModal";
import { EmptyPayrollConfirmModal } from "@/components/EmptyPayrollConfirmModal";
import { PayrollContractPrecheck } from "@/components/PayrollContractPrecheck";
import {
  EMPTY_PAYROLL_WARNING,
  PAYROLL_UPDATE_FROM_PROJECT_CONFIRM,
  PAYROLL_UPDATE_FROM_PROJECT_LEGEND,
} from "@/lib/payrollConstants";
import { openStoragePdfInNewTab } from "@/lib/storagePdfUrl";
import { PayrollItemNotesCell } from "@/components/payroll/PayrollItemNotesCell";
import {
  focusSelectInput,
  handlePayrollListGridKeyDown,
  setGridCellRef,
  type CellFocusPayload,
} from "@/lib/payrollGridNav";

/**
 * Ancho completo en la zona de contenido: compensa el padding de `(app)/layout` main
 * (`p-4 sm:p-6`) y aplica márgenes horizontales ligeros por breakpoint (nóminas / grid).
 */
const PAYROLL_PAGE_SHELL =
  "w-full min-w-0 -mx-4 sm:-mx-6 px-2 md:px-4 xl:px-6 2xl:px-8 space-y-6";

function downloadBlobAsFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Permite pintar la fase "Preparando" antes del fetch. */
function yieldToPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

const RECEIPT_PROGRESS_STEPS = [
  { id: "preparing" as const, label: "Preparando datos" },
  { id: "generating" as const, label: "Generando recibos" },
  { id: "finalizing" as const, label: "Finalizando PDF" },
];

type ReceiptGenerationPhase = (typeof RECEIPT_PROGRESS_STEPS)[number]["id"];

type Project = { id: string; name: string };

type PayrollItem = {
  id: string;
  workerId: string;
  daysWorked: number;
  paidDays?: number;
  dailyRate?: number;
  bonus: number | string;
  discount: number | string;
  infonavit: number | string;
  imss?: number | string;
  amount: number | string;
  /** Comentario opcional por concepto (ítem de nómina). */
  notes?: string | null;
  /** URL pública del PDF en Supabase (último contrato laboral del trabajador en la obra). */
  contractPdfPath?: string | null;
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

type PayrollListItem = {
  id: string;
  projectId?: string;
  weekStart: string;
  weekEnd: string;
  totalAmount: number | string;
  status?: string;
  project?: { id: string; name: string };
};

type Payroll = PayrollListItem & {
  items: PayrollItem[];
};

/** Valores editables en grilla (incl. datos legales del trabajador vía overrideWorkerData al guardar). */
type EditedPayrollItem = {
  /** Siempre alineado al trabajador del renglón; el backend resuelve si el id de ítem es obsoleto. */
  workerId: string;
  daysWorked: number;
  bonus: number;
  discount: number;
  infonavit: number;
  imss: number;
  notes: string;
  rfc: string;
  curp: string;
  nss: string;
};

function defaultEditsForItem(item: PayrollItem): EditedPayrollItem {
  return {
    workerId: item.workerId,
    daysWorked: item.daysWorked,
    bonus: Number(item.bonus ?? 0),
    discount: Number(item.discount ?? 0),
    infonavit: Number(item.infonavit ?? 0),
    imss: Number(item.imss ?? 0),
    notes: item.notes ?? "",
    rfc: item.worker?.rfc ?? "",
    curp: item.worker?.curp ?? "",
    nss: item.worker?.nss ?? "",
  };
}

function notesForApiPayload(notes: string): string | null {
  const t = notes.trim();
  return t === "" ? null : t;
}

function formatMoney(value: number | string): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(Number(value));
}

/** Uses backend paidDays and dailyRate. Base = dailyRate * paidDays. */
function computeBaseAmount(dailyRate: number, paidDays: number): number {
  return dailyRate * paidDays;
}

/** Gets dailyRate and paidDays from item; fallback when backend does not send them. */
function getDailyRateAndPaidDays(item: PayrollItem): { dailyRate: number; paidDays: number } {
  const paidDays = item.paidDays ?? (item.daysWorked >= 6 ? 7 : item.daysWorked);
  if (item.dailyRate != null && item.dailyRate !== undefined) {
    return { dailyRate: Number(item.dailyRate), paidDays };
  }
  const amt = Number(item.amount ?? 0);
  const bonus = Number(item.bonus ?? 0);
  const discount = Number(item.discount ?? 0);
  const infonavit = Number(item.infonavit ?? 0);
  const imss = Number(item.imss ?? 0);
  const base = amt + discount + infonavit + imss - bonus;
  return { dailyRate: paidDays > 0 ? base / paidDays : 0, paidDays };
}

/** Uses backend dailyRate, paidDays. Total = base + bonus - discount - infonavit - imss. */
function computeFinalAmount(
  dailyRate: number,
  paidDays: number,
  bonus: number,
  discount: number,
  infonavit: number,
  imss: number = 0
): number {
  const base = computeBaseAmount(dailyRate, paidDays);
  return base + bonus - discount - infonavit - imss;
}

function getCurrentWeekMonday(): string {
  const d = new Date();
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

type WeeklySummary = {
  weekStart: string;
  weekEnd: string;
  payroll: {
    totalPayroll: number;
    totalDeductions: number;
    totalNet: number;
  };
  pendingSupplierPayments: number;
  pendingOrders: Array<{
    id: string;
    projectId: string;
    projectName: string;
    status: string;
    createdAt: string;
    notes: string | null;
  }>;
};

const MATERIAL_ORDER_STATUS_LABEL: Record<string, string> = {
  pending: "Pendiente de aprobación",
  approved: "Aprobado",
  purchased: "Comprado",
  invoiced: "Facturado",
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function openWeeklySummaryPrint(data: WeeklySummary): void {
  const w = window.open("", "_blank");
  if (!w) return;
  const money = (n: number) =>
    new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(Number(n));
  const rows = data.pendingOrders
    .map(
      (o) =>
        `<tr><td>${escapeHtml(o.projectName)}</td><td>${escapeHtml(
          MATERIAL_ORDER_STATUS_LABEL[o.status] ?? o.status
        )}</td><td>${escapeHtml(
          new Date(o.createdAt).toLocaleString("es-MX", {
            dateStyle: "short",
            timeStyle: "short",
          })
        )}</td></tr>`
    )
    .join("");
  w.document.write(
    `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"/><title>Corte semanal</title>` +
      `<style>body{font-family:system-ui,sans-serif;padding:24px;max-width:720px;margin:0 auto;color:#111}` +
      `h1{font-size:1.25rem}h2{font-size:1rem;margin-top:1.25rem}.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}` +
      `.box{border:1px solid #ddd;border-radius:8px;padding:10px}.nums{font-variant-numeric:tabular-nums}` +
      `table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #e5e7eb;padding:6px 8px;text-align:left}th{background:#f8fafc}</style></head><body>` +
      `<h1>Corte semanal</h1><p class="nums">${escapeHtml(data.weekStart)} → ${escapeHtml(data.weekEnd)}</p>` +
      `<div class="grid">` +
      `<div class="box"><strong>Total percepciones (nómina)</strong><div class="nums">${money(data.payroll.totalPayroll)}</div></div>` +
      `<div class="box"><strong>Total deducciones</strong><div class="nums">${money(data.payroll.totalDeductions)}</div></div>` +
      `<div class="box"><strong>Total neto</strong><div class="nums">${money(data.payroll.totalNet)}</div></div>` +
      `<div class="box"><strong>Pagos proveedor pendientes</strong><div class="nums">${money(data.pendingSupplierPayments)}</div></div>` +
      `</div>` +
      `<h2>Pedidos pendientes (${data.pendingOrders.length})</h2>` +
      `<table><thead><tr><th>Obra</th><th>Estado</th><th>Alta</th></tr></thead><tbody>${rows || "<tr><td colspan='3'>Ninguno</td></tr>"}</tbody></table>` +
      `</body></html>`
  );
  w.document.close();
  w.focus();
  w.print();
}

const DEBOUNCE_MS = 800;
const SAVED_CHECK_VISIBLE_MS = 1200;

/** Checkbox maestro alineado con la columna de selección (mismo hueco que el indicador de guardado en filas). */
function PayrollSelectAllHeaderCell({
  projectLabel,
  itemIds,
  isClosed,
  selectedItems,
  onToggleAll,
}: {
  projectLabel: string;
  itemIds: string[];
  isClosed: boolean;
  selectedItems: Set<string>;
  onToggleAll: (ids: string[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const n = itemIds.length;
  const selectedCount = useMemo(
    () => itemIds.filter((id) => selectedItems.has(id)).length,
    [itemIds, selectedItems]
  );
  const allSelected = n > 0 && selectedCount === n;
  const showIndeterminate = !isClosed && selectedCount > 0 && !allSelected;

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (el) el.indeterminate = showIndeterminate;
  }, [showIndeterminate]);

  const disabled = isClosed || n === 0;

  return (
    <th className="px-2 py-1 text-left align-middle">
      <div className="flex items-center gap-1.5">
        <span
          className="inline-flex h-3.5 w-4 shrink-0 items-center justify-center"
          aria-hidden
        />
        <input
          ref={inputRef}
          type="checkbox"
          checked={allSelected && n > 0}
          disabled={disabled}
          onChange={() => {
            if (disabled) return;
            onToggleAll(itemIds);
          }}
          className="h-4 w-4 shrink-0 rounded border-slate-300 text-tuvia-primary focus:ring-tuvia-primary disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label={`Seleccionar todos los trabajadores en ${projectLabel}`}
          title={
            isClosed
              ? "Nómina cerrada: no se puede cambiar la selección"
              : n === 0
                ? "Sin trabajadores en esta nómina"
                : "Seleccionar o quitar todos en esta obra"
          }
        />
      </div>
    </th>
  );
}

export default function PayrollGridPage() {
  const { organizationId } = useUserRole();
  const { permissions: p, loading: roleLoading } = usePermissions();
  const canOperatePayroll =
    p.payroll.canCreate || p.payroll.canEdit || p.payroll.canDelete;
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);

  const [projects, setProjects] = useState<Project[]>([]);
  const [payrolls, setPayrolls] = useState<Payroll[]>([]);
  const [collapsedProjects, setCollapsedProjects] = useState<Set<string>>(new Set());
  const [editedItems, setEditedItems] = useState<Map<string, EditedPayrollItem>>(new Map());
  const [dirtyItems, setDirtyItems] = useState<Set<string>>(new Set());
  const [isEditing, setIsEditing] = useState(false);
  const [savingPayrollId, setSavingPayrollId] = useState<string | null>(null);
  const [itemSaveUi, setItemSaveUi] = useState<
    Record<string, "idle" | "saving" | "saved">
  >({});
  const itemSaveGenRef = useRef<Record<string, number>>({});
  const itemSaveUiTimersRef = useRef<
    Record<string, ReturnType<typeof setTimeout>>
  >({});
  const [navFocus, setNavFocus] = useState<CellFocusPayload | null>(null);
  const onNavCellFocused = useCallback((p: CellFocusPayload) => {
    setNavFocus(p);
  }, []);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  /** POST replace (actualizar lista desde personal en obra). */
  const [updatingPayrollId, setUpdatingPayrollId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Semana vista en la grilla (lunes ISO); alinea todas las obras a esta semana. */
  const [viewWeekStart, setViewWeekStart] = useState(getCurrentWeekMonday);
  /** Tras 409 EMPTY_PAYROLL_WARNING: obra sobre la que confirmó generar en $0. */
  const [emptyConfirmProjectId, setEmptyConfirmProjectId] = useState<string | null>(
    null
  );
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [receiptGenerationPhase, setReceiptGenerationPhase] =
    useState<ReceiptGenerationPhase | null>(null);
  const [receiptsModal, setReceiptsModal] = useState<
    | { payrollId: string; title: string }
    | {
        /** Si viene de recibos de nómina; opcional para vista previa de contratos */
        payrollId?: string;
        pdfBlob: Blob;
        title: string;
        downloadFilename: string;
      }
    | null
  >(null);
  const [documentsModal, setDocumentsModal] = useState<{
    workerName: string;
    workerId?: string;
    documents: { type: string; url: string | null }[];
  } | null>(null);
  const [contractModal, setContractModal] = useState<{
    payrollId: string;
    payroll: Payroll;
  } | null>(null);
  const [emptyPayrollConfirmOpen, setEmptyPayrollConfirmOpen] = useState(false);
  /** Tras generar contratos: URL en nube + blob para vista previa */
  const [contractSaved, setContractSaved] = useState<ContractSavedPayload | null>(null);
  /** Si es true, al guardar se persisten RFC/CURP/NSS en el trabajador (requiere backend overrideWorkerData). */
  const [overrideWorkerData, setOverrideWorkerData] = useState(false);
  const [weeklySummary, setWeeklySummary] = useState<WeeklySummary | null>(null);
  const [weeklySummaryLoading, setWeeklySummaryLoading] = useState(false);
  const [weeklySummaryError, setWeeklySummaryError] = useState<string | null>(null);

  const saveTimeoutRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const editedItemsRef = useRef(editedItems);
  editedItemsRef.current = editedItems;
  const isEditingRef = useRef(false);
  const canEditPayrollRef = useRef(p.payroll.canEdit);
  canEditPayrollRef.current = p.payroll.canEdit;
  isEditingRef.current = isEditing;
  /** Celdas con foco para navegación por teclado (id de nómina | fila | col) */
  const listGridRef = useRef<Record<string, HTMLElement | null>>({});
  const generatingPayrollRef = useRef(false);
  /** Primera carga con lista de nóminas: alinear semana con la más reciente del backend. */
  const payrollWeekBootstrappedRef = useRef(false);

  const hasProjects = projects.length > 0;
  const anyEditable = payrolls.some((p) => p.status !== "closed");

  const payrollByProjectId = useMemo(() => {
    const m = new Map<string, Payroll>();
    for (const py of payrolls) {
      const pid = py.projectId ?? py.project?.id;
      if (pid) m.set(pid, py);
    }
    return m;
  }, [payrolls]);

  const summaryWeekStart = viewWeekStart.slice(0, 10);

  const fetchWeeklySummary = useCallback(async () => {
    if (!organizationId || !p.payroll.canView) return;
    setWeeklySummaryLoading(true);
    setWeeklySummaryError(null);
    try {
      const q = new URLSearchParams();
      q.set("weekStart", summaryWeekStart);
      const data = await apiClient.get<WeeklySummary>(
        `/reports/weekly-summary?${q.toString()}`,
        opts
      );
      setWeeklySummary(data);
    } catch (e) {
      setWeeklySummaryError(e instanceof Error ? e.message : "Error al cargar corte semanal");
      setWeeklySummary(null);
    } finally {
      setWeeklySummaryLoading(false);
    }
  }, [organizationId, opts, summaryWeekStart, p.payroll.canView]);

  useEffect(() => {
    if (!loading && !roleLoading && organizationId && p.payroll.canView) {
      void fetchWeeklySummary();
    }
  }, [loading, roleLoading, organizationId, p.payroll.canView, fetchWeeklySummary]);

  const toggleProject = useCallback((projectId: string) => {
    setCollapsedProjects((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  }, []);

  const toggleItem = useCallback((id: string) => {
    setSelectedItems((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAllPayrollItems = useCallback((itemIds: string[]) => {
    setSelectedItems((prev) => {
      const next = new Set(prev);
      const allOn =
        itemIds.length > 0 && itemIds.every((id) => next.has(id));
      if (allOn) {
        itemIds.forEach((id) => next.delete(id));
      } else {
        itemIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }, []);

  /** Nóminas (obras) que tienen al menos un ítem seleccionado — para validar una sola obra en contratos/recibos. */
  const selectedPayrollIds = useMemo(() => {
    const ids = new Set<string>();
    for (const py of payrolls) {
      if ((py.items ?? []).some((it) => selectedItems.has(it.id))) {
        ids.add(py.id);
      }
    }
    return ids;
  }, [payrolls, selectedItems]);

  /** Refetches payroll data by IDs. Use after save to replace local state with fresh backend data. */
  const fetchPayroll = useCallback(
    async (payrollIds: string[]) => {
      if (!organizationId || payrollIds.length === 0) return;
      try {
        const fullPayrolls = await Promise.all(
          payrollIds.map((id) => apiClient.get<Payroll>(`/payroll/${id}`, opts))
        );
        setPayrolls(fullPayrolls);
        const initial = new Map<string, EditedPayrollItem>();
        for (const py of fullPayrolls) {
          for (const item of py.items ?? []) {
            initial.set(item.id, defaultEditsForItem(item));
          }
        }
        setEditedItems(initial);
        setDirtyItems(new Set());
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al actualizar");
      }
    },
    [organizationId, opts]
  );

  /** Reset form fields from current payroll data (e.g. on Cancel). */
  const resetEditedItemsFromPayrolls = useCallback(() => {
    const initial = new Map<string, EditedPayrollItem>();
    for (const py of payrolls) {
      for (const item of py.items ?? []) {
        initial.set(item.id, defaultEditsForItem(item));
      }
    }
    setEditedItems(initial);
    setDirtyItems(new Set());
    setOverrideWorkerData(false);
  }, [payrolls]);

  const handleCancelEdit = useCallback(() => {
    Object.values(saveTimeoutRef.current).forEach(clearTimeout);
    saveTimeoutRef.current = {};
    resetEditedItemsFromPayrolls();
    setIsEditing(false);
  }, [resetEditedItemsFromPayrolls]);

  const loadData = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    setError(null);
    try {
      const [projectsRes, payrollRes] = await Promise.all([
        apiClient.get<{ projects: Project[] }>("/projects", opts),
        apiClient.get<{ payrolls: PayrollListItem[] }>("/payroll", opts),
      ]);
      const projectsOrdered = projectsRes.projects ?? [];
      setProjects(projectsOrdered);

      const list = payrollRes.payrolls ?? [];

      let weekKey = viewWeekStart.slice(0, 10);
      if (list.length > 0 && !payrollWeekBootstrappedRef.current) {
        payrollWeekBootstrappedRef.current = true;
        weekKey = String(list[0].weekStart).slice(0, 10);
        setViewWeekStart(weekKey);
      }

      const matches = list.filter(
        (row) => String(row.weekStart).slice(0, 10) === weekKey
      );
      const byProject = new Map<string, PayrollListItem>();
      for (const row of matches) {
        const pid = row.projectId ?? row.project?.id;
        if (pid) byProject.set(pid, row);
      }

      const fetchResults = await Promise.all(
        projectsOrdered.map(async (proj) => {
          const row = byProject.get(proj.id);
          if (!row) return null;
          try {
            return await apiClient.get<Payroll>(`/payroll/${row.id}`, opts);
          } catch {
            return null;
          }
        })
      );
      const orderedPayrolls = fetchResults.filter(
        (x): x is Payroll => x != null
      );

      setPayrolls(orderedPayrolls);
      const initial = new Map<string, EditedPayrollItem>();
      for (const py of orderedPayrolls) {
        for (const item of py.items ?? []) {
          initial.set(item.id, defaultEditsForItem(item));
        }
      }
      setEditedItems(initial);
      setDirtyItems(new Set());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar");
    } finally {
      setLoading(false);
    }
  }, [organizationId, opts, viewWeekStart]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!hasProjects || payrolls.length === 0) setIsEditing(false);
  }, [hasProjects, payrolls.length]);

  useEffect(() => {
    if (!anyEditable) setIsEditing(false);
  }, [anyEditable]);

  useEffect(() => {
    payrollWeekBootstrappedRef.current = false;
  }, [organizationId]);

  /** Quitar de la selección ítems que ya no existen tras recargar nómina (no acoplado a editedItems). */
  useEffect(() => {
    const validIds = new Set(
      payrolls.flatMap((p) => (p.items ?? []).map((i) => i.id))
    );
    setSelectedItems((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [payrolls]);

  useEffect(() => {
    return () => {
      Object.values(saveTimeoutRef.current).forEach(clearTimeout);
      saveTimeoutRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (!isEditing) {
      Object.values(saveTimeoutRef.current).forEach(clearTimeout);
      saveTimeoutRef.current = {};
    }
  }, [isEditing]);

  useEffect(() => {
    return () => {
      Object.values(itemSaveUiTimersRef.current).forEach(clearTimeout);
    };
  }, []);

  const savePayrollItems = useCallback(
    async (py: Payroll) => {
      const itemIds = new Set((py.items ?? []).map((i) => i.id));
      const workerIdsInPayroll = new Set((py.items ?? []).map((i) => i.workerId));
      const items = Array.from(editedItemsRef.current.entries())
        .filter(
          ([id, val]) =>
            itemIds.has(id) || (val.workerId && workerIdsInPayroll.has(val.workerId))
        )
        .map(([payrollItemId, values]) => ({
          payrollItemId,
          workerId: values.workerId,
          daysWorked: values.daysWorked,
          bonus: values.bonus,
          discount: values.discount,
          infonavit: values.infonavit,
          imss: values.imss,
          notes: notesForApiPayload(values.notes),
          rfc: values.rfc,
          curp: values.curp,
          nss: values.nss,
        }));
      if (items.length === 0) return;
      const batchIds = items.map((i) => i.payrollItemId);
      const gen = (itemSaveGenRef.current[py.id] =
        (itemSaveGenRef.current[py.id] ?? 0) + 1);
      setItemSaveUi((prev) => {
        const next = { ...prev };
        for (const id of batchIds) next[id] = "saving";
        return next;
      });
      setSavingPayrollId(py.id);
      setError(null);
      try {
        const payload = { items };
        console.log(
          "FINAL PAYLOAD:",
          JSON.stringify(
            { path: `/payroll/${py.id}/items`, ...payload },
            null,
            2
          )
        );
        await apiClient.patch(`/payroll/${py.id}/items`, payload, opts);
        if (itemSaveGenRef.current[py.id] !== gen) return;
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
        setDirtyItems((prev) => {
          const next = new Set(prev);
          items.forEach((i) => next.delete(i.payrollItemId));
          return next;
        });
        await loadData();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al guardar");
        if (itemSaveGenRef.current[py.id] === gen) {
          setItemSaveUi((prev) => {
            const next = { ...prev };
            for (const id of batchIds) next[id] = "idle";
            return next;
          });
        }
      } finally {
        setSavingPayrollId(null);
      }
    },
    [opts, loadData]
  );

  const scheduleSave = useCallback(
    (_itemId: string, py: Payroll) => {
      const key = py.id;
      if (saveTimeoutRef.current[key]) clearTimeout(saveTimeoutRef.current[key]);
      setDirtyItems((prev) => new Set(prev).add(_itemId));
      saveTimeoutRef.current[key] = setTimeout(() => {
        delete saveTimeoutRef.current[key];
        savePayrollItems(py);
      }, DEBOUNCE_MS);
    },
    [savePayrollItems]
  );

  const updateItem = useCallback(
    (
      itemId: string,
      field: keyof EditedPayrollItem,
      value: number | string,
      py: Payroll,
      item: PayrollItem
    ) => {
      setEditedItems((prev) => {
        const next = new Map(prev);
        const current = next.get(itemId) ?? defaultEditsForItem(item);
        const merged =
          field === "rfc" || field === "curp" || field === "nss" || field === "notes"
            ? { ...current, [field]: String(value) }
            : { ...current, [field]: value as number };
        next.set(itemId, { ...merged, workerId: item.workerId });
        return next;
      });
      if (py.status !== "closed") {
        setDirtyItems((prev) => new Set(prev).add(itemId));
      }
      if (
        isEditingRef.current &&
        py.status !== "closed" &&
        canEditPayrollRef.current
      ) {
        scheduleSave(itemId, py);
      }
    },
    [scheduleSave]
  );

  const handleSave = async () => {
    Object.values(saveTimeoutRef.current).forEach(clearTimeout);
    saveTimeoutRef.current = {};
    if (payrolls.length === 0) return;
    setSaving(true);
    setError(null);
    setSuccessMessage(null);
    console.log("Saving payroll items:", editedItems);
    try {
      for (const py of payrolls) {
        const itemIds = new Set((py.items ?? []).map((i) => i.id));
        const workerIdsInPayroll = new Set((py.items ?? []).map((i) => i.workerId));
        const items = Array.from(editedItems.entries())
          .filter(
            ([id, val]) =>
              itemIds.has(id) || (val.workerId && workerIdsInPayroll.has(val.workerId))
          )
          .map(([payrollItemId, values]) => ({
            payrollItemId,
            workerId: values.workerId,
            daysWorked: values.daysWorked,
            bonus: values.bonus,
            discount: values.discount,
            infonavit: values.infonavit,
            imss: values.imss,
            notes: notesForApiPayload(values.notes),
            rfc: values.rfc,
            curp: values.curp,
            nss: values.nss,
          }));
        if (items.length > 0) {
          const batchIds = items.map((i) => i.payrollItemId);
          const gen = (itemSaveGenRef.current[py.id] =
            (itemSaveGenRef.current[py.id] ?? 0) + 1);
          setItemSaveUi((prev) => {
            const next = { ...prev };
            for (const id of batchIds) next[id] = "saving";
            return next;
          });
          const payload = {
            items,
            overrideWorkerData: overrideWorkerData === true,
          };
          console.log(
            "FINAL PAYLOAD:",
            JSON.stringify(
              { path: `/payroll/${py.id}/items`, ...payload },
              null,
              2
            )
          );
          const response = await apiClient.patch(
            `/payroll/${py.id}/items`,
            payload,
            opts
          );
          console.log("Response:", response);
          if (itemSaveGenRef.current[py.id] === gen) {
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
          }
        }
      }
      setDirtyItems(new Set());
      setOverrideWorkerData(false);
      setSuccessMessage("Cambios guardados correctamente");
      await fetchPayroll(payrolls.map((p) => p.id));
      setIsEditing(false);
      void fetchWeeklySummary();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
      setItemSaveUi((prev) => {
        const next = { ...prev };
        for (const k of Object.keys(next)) {
          if (next[k] === "saving") next[k] = "idle";
        }
        return next;
      });
    } finally {
      setSaving(false);
    }
  };

  const executeGenerate = async (force: boolean, projectId: string) => {
    if (!projectId || !viewWeekStart) return;
    setGenerating(true);
    setError(null);
    try {
      const res = force
        ? await apiClient.post<Payroll & { id?: string }>(
            `/payroll/generate/force`,
            { projectId, weekStart: viewWeekStart },
            opts
          )
        : await apiClient.post<Payroll & { id?: string }>(
            `/projects/${projectId}/payroll/generate`,
            { weekStart: viewWeekStart },
            opts
          );
      const newId = res.id ?? (res as { payrollId?: string }).payrollId;
      if (newId) {
        await loadData();
      }
      setEmptyPayrollConfirmOpen(false);
      setEmptyConfirmProjectId(null);
    } catch (e) {
      if (
        !force &&
        e instanceof Error &&
        e.message === EMPTY_PAYROLL_WARNING
      ) {
        setEmptyConfirmProjectId(projectId);
        setEmptyPayrollConfirmOpen(true);
      } else {
        setError(e instanceof Error ? e.message : "Error al generar nómina");
      }
    } finally {
      generatingPayrollRef.current = false;
      setGenerating(false);
    }
  };

  const handleGenerateForProject = (projectId: string) => {
    void executeGenerate(false, projectId);
  };

  const handlePayrollUpdateFromProject = async (
    payrollId: string,
    projectId: string
  ) => {
    if (!confirm(PAYROLL_UPDATE_FROM_PROJECT_CONFIRM)) return;
    setUpdatingPayrollId(payrollId);
    setError(null);
    setSuccessMessage(null);
    try {
      await apiClient.post<Payroll & { payrollId?: string }>(
        `/projects/${projectId}/payroll/replace`,
        { payrollId },
        opts
      );
      setSuccessMessage(
        "Lista de nómina actualizada con el personal asignado a la obra."
      );
      await loadData();
      void fetchWeeklySummary();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al actualizar la nómina");
    } finally {
      setUpdatingPayrollId(null);
    }
  };

  const handleGenerateReceipts = async () => {
    if (selectedItems.size === 0) return;
    if (selectedPayrollIds.size > 1) {
      setError("Selecciona trabajadores de una sola obra para generar recibos");
      return;
    }
    const [payrollId] = selectedPayrollIds;
    const payrollItemIds = Array.from(selectedItems);
    if (!payrollId || payrollItemIds.length === 0) return;
    setError(null);
    setReceiptGenerationPhase("preparing");
    try {
      await yieldToPaint();
      setReceiptGenerationPhase("generating");
      const res = await apiClient.raw(
        `/payroll/${payrollId}/receipts/bulk`,
        { method: "POST", body: JSON.stringify({ payrollItemIds }) },
        opts
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { message?: string }).message ?? `Error ${res.status}`);
      }
      setReceiptGenerationPhase("finalizing");
      const blob = await res.blob();
      setReceiptsModal({
        payrollId,
        pdfBlob: blob,
        title: "Recibos de nómina",
        downloadFilename: `recibos-nomina-${payrollId.slice(0, 8)}.pdf`,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al generar recibos");
    } finally {
      setReceiptGenerationPhase(null);
    }
  };

  const handleOpenContractModal = () => {
    if (selectedItems.size === 0) return;
    if (selectedPayrollIds.size > 1) {
      setError("Selecciona trabajadores de una sola obra para generar contratos");
      return;
    }
    const [payrollId] = selectedPayrollIds;
    const payroll = payrolls.find((p) => p.id === payrollId);
    const hasSelected = (payroll?.items ?? []).some((it) => selectedItems.has(it.id));
    if (!payrollId || !payroll || !hasSelected) return;
    setError(null);
    setContractModal({ payrollId, payroll });
  };

  if (!roleLoading && !canOperatePayroll) {
    return (
      <div className={PAYROLL_PAGE_SHELL}>
        <AppLink
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver
        </AppLink>
        <div className="rounded-lg bg-white p-8 shadow-sm text-center text-tuvia-dark/60">
          No tienes permiso para ver nóminas.
        </div>
      </div>
    );
  }

  return (
    <div className={PAYROLL_PAGE_SHELL}>
      <div className="flex items-center justify-between flex-wrap gap-4">
        <AppLink
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver
        </AppLink>
        <div className="flex items-center gap-2">
          <AppLink
            href="/payroll/history"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <History className="w-4 h-4" />
            Ver nóminas generadas
          </AppLink>
          {payrolls
            .filter((p) => p.status !== "draft")
            .map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  setReceiptsModal({
                    payrollId: p.id,
                    title: `Recibos — ${p.project?.name ?? "Nómina"}`,
                  })
                }
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
              >
                <Printer className="w-4 h-4" />
                {p.project?.name ?? "Imprimir recibos"}
              </button>
            ))}
        </div>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-xl font-semibold text-tuvia-dark">Nómina</h1>
          {payrolls.length > 0 && anyEditable && (
            <>
              {!isEditing ? (
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  <Pencil className="w-4 h-4" />
                  Editar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                >
                  Cancelar
                </button>
              )}
              {isEditing && (
                <span className="text-xs font-medium text-tuvia-primary bg-tuvia-primary/10 px-2 py-1 rounded-md">
                  Modo edición
                </span>
              )}
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          {selectedItems.size > 0 && (
            <>
              <button
                type="button"
                onClick={handleOpenContractModal}
                disabled={!!receiptGenerationPhase || selectedPayrollIds.size > 1}
                title={selectedPayrollIds.size > 1 ? "Selecciona trabajadores de una sola obra" : undefined}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
              >
                <FileSignature className="w-4 h-4" />
                Generar contratos
              </button>
              <button
                type="button"
                onClick={handleGenerateReceipts}
                disabled={!!receiptGenerationPhase || selectedPayrollIds.size > 1}
                title={selectedPayrollIds.size > 1 ? "Selecciona trabajadores de una sola obra" : undefined}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                {receiptGenerationPhase ? "En proceso…" : "Generar recibos"}
              </button>
            </>
          )}
          {anyEditable && isEditing && (
            <PrimaryButton
              onClick={handleSave}
              disabled={saving || dirtyItems.size === 0}
              title={dirtyItems.size === 0 ? "No hay cambios pendientes" : undefined}
            >
              {saving ? "Guardando…" : "Guardar cambios"}
            </PrimaryButton>
          )}
        </div>
      </div>

      {receiptGenerationPhase && (
        <div
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <p className="text-sm font-semibold text-tuvia-dark mb-1">
            Generando recibos de nómina
          </p>
          <p className="text-xs text-tuvia-dark/60 mb-4">
            Puedes seguir el avance del servidor. No cierres esta pestaña.
          </p>
          <ol className="space-y-3 list-none m-0 p-0">
            {RECEIPT_PROGRESS_STEPS.map((step, idx) => {
              const currentIdx = RECEIPT_PROGRESS_STEPS.findIndex(
                (s) => s.id === receiptGenerationPhase
              );
              const done = idx < currentIdx;
              const active = idx === currentIdx;
              return (
                <li key={step.id} className="flex items-start gap-3">
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-colors",
                      done && "bg-emerald-100 text-emerald-700",
                      active &&
                        "bg-tuvia-primary text-white shadow-md ring-4 ring-tuvia-primary/20",
                      !done && !active && "bg-slate-100 text-slate-400"
                    )}
                    aria-hidden
                  >
                    {done ? (
                      <CheckCircle2 className="w-4 h-4" strokeWidth={2.5} />
                    ) : active ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
                    ) : (
                      <span>{idx + 1}</span>
                    )}
                  </span>
                  <div className="flex-1 min-w-0 pt-0.5">
                    <p
                      className={cn(
                        "text-sm font-medium",
                        active && "text-tuvia-dark",
                        done && "text-emerald-800",
                        !done && !active && "text-slate-400"
                      )}
                    >
                      {step.label}
                    </p>
                    {active && (
                      <div
                        className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden"
                        aria-hidden
                      >
                        <div className="h-full w-2/3 rounded-full bg-tuvia-primary animate-pulse" />
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}
      {successMessage && (
        <div className="p-4 rounded-lg bg-green-50 border border-green-200 text-green-700 text-sm">
          {successMessage}
        </div>
      )}

      {loading ? (
        <p className="text-tuvia-dark/60 py-12 text-center">Cargando…</p>
      ) : !hasProjects ? (
        <div className="rounded-lg bg-white p-8 shadow-sm">
          <h2 className="text-lg font-semibold text-tuvia-dark mb-2">
            Sin obras
          </h2>
          <p className="text-sm text-tuvia-dark/60 mb-4">
            Crea una obra en el sistema para poder generar y revisar nóminas por
            semana.
          </p>
          <AppLink
            href="/projects"
            className="inline-flex text-sm font-medium text-tuvia-primary hover:underline"
          >
            Ir a obras
          </AppLink>
        </div>
      ) : (
        <>
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm flex flex-wrap items-center gap-3">
            <label className="text-sm font-medium text-tuvia-dark whitespace-nowrap">
              Semana (inicia lunes)
            </label>
            <input
              type="date"
              value={viewWeekStart}
              onChange={(e) => setViewWeekStart(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm min-w-[11rem]"
            />
            <p className="text-xs text-tuvia-dark/60 max-w-xl leading-snug">
              Se listan todas tus obras. Si una no tiene nómina en esta semana,
              puedes generarla desde la misma fila sin cambiar de pantalla.
            </p>
          </div>
          <div
            className={`min-w-0 w-full rounded-lg bg-white shadow-sm overflow-hidden flex flex-col transition-shadow ${
              isEditing ? "ring-2 ring-tuvia-primary/25 shadow-md" : ""
            }`}
          >
            <div className="w-full min-w-0 max-h-[70vh] overflow-y-auto divide-y divide-slate-200 flex-1">
              {projects.map((proj) => {
                const py = payrollByProjectId.get(proj.id) ?? null;
                const projectId = proj.id;
                const projectName = proj.name;
                const isCollapsed = collapsedProjects.has(projectId);

                if (!py) {
                  return (
                    <section
                      key={projectId}
                      className="border-b border-slate-200 last:border-b-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-100 hover:bg-slate-200/80 transition-colors">
                        <button
                          type="button"
                          onClick={() => toggleProject(projectId)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {isCollapsed ? (
                              <ChevronRight className="w-5 h-5 shrink-0 text-tuvia-dark/70" />
                            ) : (
                              <ChevronDown className="w-5 h-5 shrink-0 text-tuvia-dark/70" />
                            )}
                            <span className="font-semibold text-tuvia-dark truncate">
                              {projectName}
                            </span>
                            <span className="text-xs font-medium text-slate-500 shrink-0">
                              Sin nómina esta semana
                            </span>
                          </span>
                        </button>
                      </div>
                      {!isCollapsed && (
                        <div className="px-4 py-6 space-y-4 bg-white border-t border-slate-100">
                          <p className="text-sm text-tuvia-dark/70">
                            No hay nómina generada para{" "}
                            <span className="font-medium tabular-nums">
                              {viewWeekStart.slice(0, 10)}
                            </span>{" "}
                            en esta obra. Genera una para incluir al personal
                            asignado.
                          </p>
                          <div className="max-w-xl">
                            <PayrollContractPrecheck
                              projectId={proj.id}
                              weekStart={viewWeekStart}
                              apiOptions={opts ?? {}}
                              canViewWarnings={p.payroll.canView}
                              canAutoGenerate={
                                p.payroll.canCreate && p.contracts.canCreate
                              }
                            />
                          </div>
                          <PrimaryButton
                            type="button"
                            onClick={() =>
                              handleGenerateForProject(proj.id)
                            }
                            disabled={
                              generating ||
                              !p.payroll.canCreate ||
                              updatingPayrollId !== null
                            }
                          >
                            {generating ? (
                              "Generando…"
                            ) : (
                              <>
                                <Plus className="w-4 h-4" />
                                Generar nómina
                              </>
                            )}
                          </PrimaryButton>
                        </div>
                      )}
                    </section>
                  );
                }

                const replaceProjectId = projectId;
              const isClosed = py.status === "closed";
              const items = py.items ?? [];
              const subtotal = items.reduce((sum, item) => {
                const edits = editedItems.get(item.id) ?? defaultEditsForItem(item);
                const { dailyRate, paidDays } = getDailyRateAndPaidDays(item);
                return sum + computeFinalAmount(
                  dailyRate,
                  paidDays,
                  edits.bonus,
                  edits.discount,
                  edits.infonavit,
                  edits.imss
                );
              }, 0);
              return (
                <section key={projectId} className="border-b border-slate-200 last:border-b-0">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-100 hover:bg-slate-200/80 transition-colors">
                    <button
                      type="button"
                      onClick={() => toggleProject(projectId)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {isCollapsed ? (
                          <ChevronRight className="w-5 h-5 shrink-0 text-tuvia-dark/70" />
                        ) : (
                          <ChevronDown className="w-5 h-5 shrink-0 text-tuvia-dark/70" />
                        )}
                        <span className="font-semibold text-tuvia-dark truncate">
                          {projectName}
                        </span>
                        {savingPayrollId === py.id && (
                          <span className="inline-flex items-center gap-1 text-xs text-amber-600 font-medium shrink-0">
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden />
                            Guardando…
                          </span>
                        )}
                      </span>
                    </button>
                    <div className="flex flex-wrap items-end gap-3 shrink-0 justify-end w-full sm:w-auto">
                      {!isClosed &&
                        replaceProjectId &&
                        canOperatePayroll && (
                          <div className="flex flex-col items-stretch sm:items-end gap-1 max-w-full sm:max-w-[280px]">
                            <button
                              type="button"
                              onClick={() =>
                                void handlePayrollUpdateFromProject(
                                  py.id,
                                  replaceProjectId
                                )
                              }
                              disabled={
                                updatingPayrollId !== null ||
                                generating ||
                                savingPayrollId === py.id
                              }
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-1.5 text-sm font-medium text-amber-950 shadow-sm hover:bg-amber-100 disabled:opacity-50 disabled:pointer-events-none"
                            >
                              <RefreshCw
                                className={`w-4 h-4 shrink-0 ${updatingPayrollId === py.id ? "animate-spin" : ""}`}
                                aria-hidden
                              />
                              {updatingPayrollId === py.id
                                ? "Actualizando…"
                                : "Actualizar"}
                            </button>
                            <p className="text-[11px] leading-snug text-slate-600 sm:text-right">
                              {PAYROLL_UPDATE_FROM_PROJECT_LEGEND}
                            </p>
                          </div>
                        )}
                      {!isCollapsed && (
                        <span className="text-sm font-semibold text-tuvia-dark tabular-nums whitespace-nowrap">
                          Subtotal: {formatMoney(subtotal)}
                        </span>
                      )}
                    </div>
                  </div>
                  {!isCollapsed && (
                    <>
                      <div className="w-full min-w-0 overflow-x-auto">
                        <div className="inline-block min-w-full">
                          <table
                          className="w-max min-w-full text-sm border-collapse table-fixed"
                          onFocusCapture={(e) => {
                            const t = e.target as HTMLElement;
                            const c = t.dataset?.navCol;
                            if (c == null) return;
                            setNavFocus({
                              gridId: t.dataset.navGrid ?? "",
                              row: Number(t.dataset.navRow),
                              col: Number(t.dataset.navCol),
                            });
                          }}
                          onBlurCapture={(e) => {
                            const n = e.relatedTarget as Node | null;
                            if (n && (e.currentTarget as HTMLElement).contains(n)) {
                              return;
                            }
                            setNavFocus(null);
                          }}
                        >
                            <colgroup>
                              <col className="w-10" />
                              <col className="w-56" />
                              <col className="w-10" />
                              <col className="w-10" />
                              <col className="w-40" />
                              <col className="w-48" />
                              <col className="w-40" />
                              <col className="w-20" />
                              <col className="w-28" />
                              <col className="w-28" />
                              <col className="w-28" />
                              <col className="w-28" />
                              <col className="w-28" />
                              <col className="w-56" />
                              <col className="w-28" />
                            </colgroup>
                            <thead className="sticky top-0 z-20 border-b border-slate-200 bg-white shadow-sm">
                            <tr>
                              <PayrollSelectAllHeaderCell
                                projectLabel={projectName}
                                itemIds={items.map((i) => i.id)}
                                isClosed={isClosed}
                                selectedItems={selectedItems}
                                onToggleAll={toggleSelectAllPayrollItems}
                              />
                              <th className="px-2 py-1 text-left font-medium text-tuvia-dark whitespace-nowrap">
                                Trabajador
                              </th>
                              <th className="px-2 py-1 text-center font-medium text-slate-500 text-xs whitespace-nowrap" title="Documentos">
                                Docs
                              </th>
                              <th className="px-2 py-1 text-center font-medium text-slate-500 text-xs whitespace-nowrap" title="Contrato">
                                Contr.
                              </th>
                              <th className="px-2 py-1 text-left font-medium text-tuvia-dark whitespace-nowrap">
                                RFC
                              </th>
                              <th className="px-2 py-1 text-left font-medium text-tuvia-dark whitespace-nowrap">
                                CURP
                              </th>
                              <th className="px-2 py-1 text-left font-medium text-tuvia-dark whitespace-nowrap">
                                NSS
                              </th>
                              <th className="px-2 py-1 text-right font-medium text-tuvia-dark whitespace-nowrap">
                                Días
                              </th>
                              <th className="px-2 py-1 text-right font-medium text-tuvia-dark whitespace-nowrap">
                                Base
                              </th>
                              <th className="px-2 py-1 text-right font-medium text-tuvia-dark whitespace-nowrap">
                                Bono
                              </th>
                              <th className="px-2 py-1 text-right font-medium text-tuvia-dark whitespace-nowrap">
                                Desc.
                              </th>
                              <th className="px-2 py-1 text-right font-medium text-tuvia-dark whitespace-nowrap">
                                INFON.
                              </th>
                              <th className="px-2 py-1 text-right font-medium text-tuvia-dark whitespace-nowrap">
                                IMSS
                              </th>
                              <th className="px-2 py-1 text-left font-medium text-tuvia-dark whitespace-nowrap">
                                Comentarios
                              </th>
                              <th className="px-2 py-1 text-right font-semibold text-tuvia-dark whitespace-nowrap">
                                Total
                              </th>
                            </tr>
                            </thead>
                          <tbody>
                            {items.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={15}
                                  className="px-2 py-6 text-center align-middle text-tuvia-dark/60"
                                >
                                  No hay registros en esta nómina
                                </td>
                              </tr>
                            ) : (
                              items.map((item, rowIndex) => {
                                const isSelected = selectedItems.has(item.id);
                                const edits = editedItems.get(item.id) ?? defaultEditsForItem(item);
                                const { dailyRate, paidDays } = getDailyRateAndPaidDays(item);
                                const baseAmount = computeBaseAmount(dailyRate, paidDays);
                                const finalAmount = computeFinalAmount(
                                  dailyRate,
                                  paidDays,
                                  edits.bonus,
                                  edits.discount,
                                  edits.infonavit,
                                  edits.imss
                                );
                                const docsCount = (item.worker?.documents ?? []).filter((d) => d.url).length;
                                const isDirty = dirtyItems.has(item.id);
                                const inputsDisabled = isClosed || !isEditing;
                                const numberFieldClass =
                                  `w-full text-sm text-right tabular-nums box-border rounded border px-1 py-0.5 ${
                                    inputsDisabled
                                      ? "border-slate-200 bg-slate-50 text-slate-600 cursor-not-allowed"
                                      : isDirty
                                        ? "border-amber-400 bg-amber-50/50"
                                        : "border-slate-200 bg-white"
                                  }`;
                                const legalFieldClass =
                                  `w-full text-sm text-left box-border rounded border px-1 py-0.5 ${
                                    inputsDisabled
                                      ? "border-slate-200 bg-slate-50 text-slate-600 cursor-not-allowed"
                                      : isDirty
                                        ? "border-amber-400 bg-amber-50/50"
                                        : "border-slate-200 bg-white"
                                  }`;
                                const gref = (col: number) => (el: HTMLElement | null) => {
                                  setGridCellRef(listGridRef, py.id, rowIndex, col, el);
                                };
                                const gridKeyNav = !inputsDisabled
                                  ? (col: number) => (e: KeyboardEvent) =>
                                      handlePayrollListGridKeyDown(e, {
                                        gridId: py.id,
                                        row: rowIndex,
                                        col,
                                        totalRows: items.length,
                                        store: listGridRef,
                                        onCellFocused: onNavCellFocused,
                                      })
                                  : undefined;
                                const rowSave = itemSaveUi[item.id] ?? "idle";
                                const rowNavActive =
                                  navFocus?.gridId === py.id && navFocus?.row === rowIndex;
                                const tCell = (g: number | null) =>
                                  g != null && rowNavActive && navFocus?.col === g
                                    ? "ring-1 ring-tuvia-primary/40 ring-inset bg-slate-50/25 rounded-sm"
                                    : "";
                                return (
                                  <tr
                                    key={item.id}
                                    className={cn(
                                      "border-b border-slate-100 hover:bg-slate-50",
                                      isDirty && "bg-amber-50/30",
                                      rowNavActive && "bg-slate-100/30"
                                    )}
                                  >
                                    <td
                                      className={cn("px-2 py-1 align-middle", tCell(0))}
                                    >
                                      <div className="flex items-center gap-1.5">
                                        <span
                                          className="inline-flex h-3.5 w-4 shrink-0 items-center justify-center transition-transform duration-300 ease-out will-change-transform"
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
                                            <span className="block h-1.5 w-1.5 rounded-full bg-slate-300 transition-opacity duration-500 ease-in-out" />
                                          )}
                                        </span>
                                        <input
                                          type="checkbox"
                                          ref={gref(0)}
                                          data-nav-col={0}
                                          data-nav-row={rowIndex}
                                          data-nav-grid={py.id}
                                          checked={isSelected}
                                          onChange={() => toggleItem(item.id)}
                                          onKeyDown={gridKeyNav?.(0)}
                                          disabled={isClosed}
                                          className="h-4 w-4 rounded border-slate-300 text-tuvia-primary focus:ring-tuvia-primary"
                                        />
                                      </div>
                                    </td>
                                    <td className="px-2 py-1 align-middle text-left text-tuvia-dark bg-slate-50/80">
                                      <div className="text-sm font-medium leading-tight">{item.worker?.name ?? "—"}</div>
                                      <div className="text-xs text-tuvia-dark/60 break-words leading-tight">
                                        {item.worker?.position ?? "—"}
                                      </div>
                                    </td>
                                    <td
                                      className={cn(
                                        "px-2 py-1 align-middle text-center",
                                        tCell(1)
                                      )}
                                    >
                                      <button
                                        type="button"
                                        ref={gref(1)}
                                        data-nav-col={1}
                                        data-nav-row={rowIndex}
                                        data-nav-grid={py.id}
                                        onKeyDown={gridKeyNav?.(1)}
                                        onClick={() =>
                                          setDocumentsModal({
                                            workerName: item.worker?.name ?? "—",
                                            workerId: item.worker?.id ?? item.workerId,
                                            documents: item.worker?.documents ?? [],
                                          })
                                        }
                                        className="inline-flex items-center gap-0.5 text-slate-600 hover:text-tuvia-primary"
                                        title={`${docsCount} documento(s): Ver`}
                                      >
                                        {docsCount > 0 ? (
                                          <FileCheck className="w-4 h-4 text-emerald-600" />
                                        ) : (
                                          <FileText className="w-4 h-4 text-slate-400" />
                                        )}
                                      </button>
                                    </td>
                                    <td
                                      className={cn("px-2 py-1 align-middle text-center", tCell(2))}
                                    >
                                      {item.contractPdfPath ? (
                                        <button
                                          type="button"
                                          ref={gref(2)}
                                          data-nav-col={2}
                                          data-nav-row={rowIndex}
                                          data-nav-grid={py.id}
                                          onKeyDown={gridKeyNav?.(2)}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            void openStoragePdfInNewTab(
                                              item.contractPdfPath,
                                              organizationId
                                            );
                                          }}
                                          className="inline-flex items-center gap-0.5 text-slate-600 hover:text-tuvia-primary"
                                          title="Ver contrato (PDF)"
                                        >
                                          <Link2 className="w-4 h-4" />
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          ref={gref(2)}
                                          data-nav-col={2}
                                          data-nav-row={rowIndex}
                                          data-nav-grid={py.id}
                                          onKeyDown={gridKeyNav?.(2)}
                                          onClick={() => {}}
                                          className="text-slate-300 cursor-default"
                                          title="Sin contrato generado"
                                          aria-label="Sin contrato generado"
                                        >
                                          —
                                        </button>
                                      )}
                                    </td>
                                    <td className={cn("px-2 py-1 align-middle bg-white", tCell(3))}>
                                      <input
                                        type="text"
                                        ref={gref(3)}
                                        data-nav-col={3}
                                        data-nav-row={rowIndex}
                                        data-nav-grid={py.id}
                                        value={edits.rfc ?? item.worker?.rfc ?? ""}
                                        onChange={(e) =>
                                          updateItem(item.id, "rfc", e.target.value, py, item)
                                        }
                                        onFocus={!inputsDisabled ? focusSelectInput : undefined}
                                        onKeyDown={gridKeyNav?.(3)}
                                        disabled={inputsDisabled}
                                        className={`${legalFieldClass} uppercase`}
                                        autoComplete="off"
                                        placeholder="RFC"
                                      />
                                    </td>
                                    <td className={cn("px-2 py-1 align-middle bg-white", tCell(4))}>
                                      <input
                                        type="text"
                                        ref={gref(4)}
                                        data-nav-col={4}
                                        data-nav-row={rowIndex}
                                        data-nav-grid={py.id}
                                        value={edits.curp ?? item.worker?.curp ?? ""}
                                        onChange={(e) =>
                                          updateItem(item.id, "curp", e.target.value, py, item)
                                        }
                                        onFocus={!inputsDisabled ? focusSelectInput : undefined}
                                        onKeyDown={gridKeyNav?.(4)}
                                        disabled={inputsDisabled}
                                        className={`${legalFieldClass} uppercase`}
                                        autoComplete="off"
                                        placeholder="CURP"
                                      />
                                    </td>
                                    <td className={cn("px-2 py-1 align-middle bg-white", tCell(5))}>
                                      <input
                                        type="text"
                                        ref={gref(5)}
                                        data-nav-col={5}
                                        data-nav-row={rowIndex}
                                        data-nav-grid={py.id}
                                        value={edits.nss ?? item.worker?.nss ?? ""}
                                        onChange={(e) =>
                                          updateItem(item.id, "nss", e.target.value, py, item)
                                        }
                                        onFocus={!inputsDisabled ? focusSelectInput : undefined}
                                        onKeyDown={gridKeyNav?.(5)}
                                        disabled={inputsDisabled}
                                        className={legalFieldClass}
                                        autoComplete="off"
                                        placeholder="NSS"
                                      />
                                    </td>
                                    <td className={cn("px-2 py-1 align-middle bg-white", tCell(6))}>
                                      <input
                                        type="number"
                                        ref={gref(6)}
                                        data-nav-col={6}
                                        data-nav-row={rowIndex}
                                        data-nav-grid={py.id}
                                        min={0}
                                        max={7}
                                        value={edits.daysWorked}
                                        onChange={(e) =>
                                          updateItem(
                                            item.id,
                                            "daysWorked",
                                            Math.max(0, Math.min(7, Number(e.target.value) || 0)),
                                            py,
                                            item
                                          )
                                        }
                                        onFocus={!inputsDisabled ? focusSelectInput : undefined}
                                        onKeyDown={gridKeyNav?.(6)}
                                        disabled={inputsDisabled}
                                        className={numberFieldClass}
                                      />
                                    </td>
                                    <td className="px-2 py-1 align-middle bg-slate-100/80 text-slate-600 tabular-nums text-right text-sm">
                                      {formatMoney(baseAmount)}
                                    </td>
                                    <td className={cn("px-2 py-1 align-middle bg-white", tCell(7))}>
                                      <input
                                        type="number"
                                        ref={gref(7)}
                                        data-nav-col={7}
                                        data-nav-row={rowIndex}
                                        data-nav-grid={py.id}
                                        min={0}
                                        step={0.01}
                                        value={edits.bonus}
                                        onChange={(e) =>
                                          updateItem(item.id, "bonus", Math.max(0, Number(e.target.value) || 0), py, item)
                                        }
                                        onFocus={!inputsDisabled ? focusSelectInput : undefined}
                                        onKeyDown={gridKeyNav?.(7)}
                                        disabled={inputsDisabled}
                                        className={numberFieldClass}
                                      />
                                    </td>
                                    <td className={cn("px-2 py-1 align-middle bg-white", tCell(8))}>
                                      <input
                                        type="number"
                                        ref={gref(8)}
                                        data-nav-col={8}
                                        data-nav-row={rowIndex}
                                        data-nav-grid={py.id}
                                        min={0}
                                        step={0.01}
                                        value={edits.discount}
                                        onChange={(e) =>
                                          updateItem(item.id, "discount", Math.max(0, Number(e.target.value) || 0), py, item)
                                        }
                                        onFocus={!inputsDisabled ? focusSelectInput : undefined}
                                        onKeyDown={gridKeyNav?.(8)}
                                        disabled={inputsDisabled}
                                        className={numberFieldClass}
                                      />
                                    </td>
                                    <td className={cn("px-2 py-1 align-middle bg-white", tCell(9))}>
                                      <input
                                        type="number"
                                        ref={gref(9)}
                                        data-nav-col={9}
                                        data-nav-row={rowIndex}
                                        data-nav-grid={py.id}
                                        min={0}
                                        step={0.01}
                                        value={edits.infonavit}
                                        onChange={(e) =>
                                          updateItem(item.id, "infonavit", Math.max(0, Number(e.target.value) || 0), py, item)
                                        }
                                        onFocus={!inputsDisabled ? focusSelectInput : undefined}
                                        onKeyDown={gridKeyNav?.(9)}
                                        disabled={inputsDisabled}
                                        className={numberFieldClass}
                                      />
                                    </td>
                                    <td className={cn("px-2 py-1 align-middle bg-white", tCell(10))}>
                                      <input
                                        type="number"
                                        ref={gref(10)}
                                        data-nav-col={10}
                                        data-nav-row={rowIndex}
                                        data-nav-grid={py.id}
                                        min={0}
                                        step={0.01}
                                        value={edits.imss}
                                        onChange={(e) =>
                                          updateItem(item.id, "imss", Math.max(0, Number(e.target.value) || 0), py, item)
                                        }
                                        onFocus={!inputsDisabled ? focusSelectInput : undefined}
                                        onKeyDown={gridKeyNav?.(10)}
                                        disabled={inputsDisabled}
                                        className={numberFieldClass}
                                      />
                                    </td>
                                    <td
                                      className={cn(
                                        "px-2 py-1 align-middle bg-white text-left",
                                        tCell(11)
                                      )}
                                    >
                                      <PayrollItemNotesCell
                                        value={edits.notes}
                                        disabled={inputsDisabled}
                                        onChange={(next) =>
                                          updateItem(item.id, "notes", next, py, item)
                                        }
                                        actionButtonRef={gref(11)}
                                        onActionButtonKeyDown={gridKeyNav?.(11)}
                                        navData={{
                                          col: 11,
                                          row: rowIndex,
                                          gridId: py.id,
                                        }}
                                      />
                                    </td>
                                    <td className="px-2 py-1 align-middle text-right font-semibold text-tuvia-dark bg-slate-100 tabular-nums">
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
                      <div className="border-t border-slate-200 px-4 py-2.5 bg-slate-50 flex items-center justify-between">
                        <span className="text-sm font-semibold text-tuvia-dark tabular-nums">
                          Subtotal {projectName}: {formatMoney(subtotal)}
                        </span>
                        {py.status === "closed" && (
                          <button
                            type="button"
                            onClick={() =>
                              setReceiptsModal({
                                payrollId: py.id,
                                title: `Recibos — ${projectName}`,
                              })
                            }
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-800"
                          >
                            <Printer className="w-4 h-4" />
                            Imprimir recibos
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </section>
              );
            })}
          </div>
          <div className="sticky bottom-0 border-t-2 border-tuvia-primary/30 bg-slate-100 px-4 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-sm font-medium text-tuvia-dark/70">
                Total en tiempo real
              </span>
              {anyEditable && isEditing && (
                <>
                  <label className="flex items-center gap-2 text-sm text-tuvia-dark cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={overrideWorkerData}
                      onChange={(e) => setOverrideWorkerData(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-tuvia-primary focus:ring-tuvia-primary"
                    />
                    Actualizar datos del trabajador
                  </label>
                  <PrimaryButton onClick={handleSave} disabled={saving || dirtyItems.size === 0}>
                    {saving ? "Guardando…" : "Guardar cambios"}
                  </PrimaryButton>
                </>
              )}
            </div>
            <span className="text-lg font-bold text-tuvia-dark tabular-nums">
              {formatMoney(
                payrolls.reduce((sum, py) => {
                  const items = py.items ?? [];
                  return sum + items.reduce((s, item) => {
                    const edits = editedItems.get(item.id) ?? defaultEditsForItem(item);
                    const { dailyRate, paidDays } = getDailyRateAndPaidDays(item);
                    return s + computeFinalAmount(
                      dailyRate,
                      paidDays,
                      edits.bonus,
                      edits.discount,
                      edits.infonavit,
                      edits.imss
                    );
                  }, 0);
                }, 0)
              )}
            </span>
          </div>
        </div>
        </>
      )}

      {!loading && !roleLoading && organizationId && p.payroll.canView && (
        <section
          className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden"
          aria-labelledby="weekly-cut-heading"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-100 bg-slate-50/90">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-tuvia-primary shrink-0" aria-hidden />
              <div>
                <h2 id="weekly-cut-heading" className="text-sm font-semibold text-tuvia-dark">
                  Corte semanal
                </h2>
                <p className="text-xs text-tuvia-dark/60">
                  Semana {summaryWeekStart}
                  {weeklySummary?.weekEnd ? ` → ${weeklySummary.weekEnd}` : ""} · Todas las obras
                </p>
              </div>
            </div>
            {weeklySummary && (
              <button
                type="button"
                onClick={() => openWeeklySummaryPrint(weeklySummary)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Printer className="w-3.5 h-3.5" />
                Exportar PDF / imprimir
              </button>
            )}
          </div>
          <div className="p-4 space-y-4">
            {weeklySummaryError && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                {weeklySummaryError}
              </p>
            )}
            {weeklySummaryLoading && !weeklySummary ? (
              <p className="text-sm text-tuvia-dark/60 py-4 text-center">Cargando resumen…</p>
            ) : weeklySummary ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3">
                    <p className="text-xs font-medium text-tuvia-dark/60 uppercase tracking-wide">
                      Total nómina
                    </p>
                    <p className="text-lg font-bold text-tuvia-dark tabular-nums mt-1">
                      {formatMoney(weeklySummary.payroll.totalPayroll)}
                    </p>
                    <p className="text-[10px] text-tuvia-dark/45 mt-0.5">Percepciones (bruto)</p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3">
                    <p className="text-xs font-medium text-tuvia-dark/60 uppercase tracking-wide">
                      Deducciones
                    </p>
                    <p className="text-lg font-bold text-tuvia-dark tabular-nums mt-1">
                      {formatMoney(weeklySummary.payroll.totalDeductions)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3">
                    <p className="text-xs font-medium text-tuvia-dark/60 uppercase tracking-wide">
                      Neto
                    </p>
                    <p className="text-lg font-bold text-tuvia-primary tabular-nums mt-1">
                      {formatMoney(weeklySummary.payroll.totalNet)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-amber-100 bg-amber-50/60 p-3">
                    <p className="text-xs font-medium text-amber-900/70 uppercase tracking-wide">
                      Pagos proveedor pendientes
                    </p>
                    <p className="text-lg font-bold text-amber-950 tabular-nums mt-1">
                      {formatMoney(weeklySummary.pendingSupplierPayments)}
                    </p>
                  </div>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-tuvia-dark/80 uppercase tracking-wide mb-2">
                    Pedidos de materiales pendientes
                  </h3>
                  {weeklySummary.pendingOrders.length === 0 ? (
                    <p className="text-sm text-tuvia-dark/50 py-2">No hay pedidos en pendiente o aprobado.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 border border-slate-100 rounded-lg overflow-hidden max-h-48 overflow-y-auto">
                      {weeklySummary.pendingOrders.map((o) => (
                        <li
                          key={o.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 bg-white hover:bg-slate-50/80 text-sm"
                        >
                          <div className="min-w-0">
                            <AppLink
                              href={`/projects/${o.projectId}/orders`}
                              className="font-medium text-tuvia-primary hover:underline"
                            >
                              {o.projectName}
                            </AppLink>
                            <span className="text-tuvia-dark/50 mx-1">·</span>
                            <span className="text-tuvia-dark/70">
                              {MATERIAL_ORDER_STATUS_LABEL[o.status] ?? o.status}
                            </span>
                            {o.notes ? (
                              <p className="text-xs text-tuvia-dark/50 truncate max-w-md mt-0.5">
                                {o.notes}
                              </p>
                            ) : null}
                          </div>
                          <span className="text-xs text-tuvia-dark/45 tabular-nums shrink-0">
                            {new Date(o.createdAt).toLocaleDateString("es-MX", {
                              day: "numeric",
                              month: "short",
                            })}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </section>
      )}

      {receiptsModal && (
        <PdfPreviewModal
          payrollId={receiptsModal.payrollId}
          title={receiptsModal.title}
          onClose={() => setReceiptsModal(null)}
          pdfBlob={"pdfBlob" in receiptsModal ? receiptsModal.pdfBlob : undefined}
          downloadFilename={"downloadFilename" in receiptsModal ? receiptsModal.downloadFilename : undefined}
        />
      )}
      {documentsModal && (
        <WorkerDocumentsModal
          workerName={documentsModal.workerName}
          documents={documentsModal.documents}
          workerId={documentsModal.workerId}
          organizationId={organizationId}
          onDocumentUploaded={loadData}
          canUpload={p.workers.canEdit}
          onClose={() => setDocumentsModal(null)}
        />
      )}
      {contractSaved && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="contract-saved-title"
        >
          <div className="rounded-xl border border-slate-200 bg-white shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-emerald-50/80">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" aria-hidden />
                <div>
                  <h2 id="contract-saved-title" className="font-semibold text-tuvia-dark">
                    {contractSaved.isZipResponse ? "Contratos generados" : "Contrato guardado"}
                  </h2>
                  <p className="text-sm text-tuvia-dark/70 mt-1">
                    {contractSaved.isZipResponse
                      ? "Se generaron múltiples contratos. Descárgalos en un archivo ZIP. Cada PDF quedó almacenado en el sistema."
                      : contractSaved.pdfPath
                        ? "El PDF quedó almacenado. Puedes abrirlo o descargarlo desde la URL pública."
                        : "El PDF se generó correctamente. Abre la vista previa para revisarlo (la URL en nube no está disponible)."}
                  </p>
                  {contractSaved.warningMessage && (
                    <div
                      className="mt-3 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
                      role="status"
                    >
                      <AlertTriangle
                        className="w-5 h-5 shrink-0 text-amber-600"
                        aria-hidden
                      />
                      <span>{contractSaved.warningMessage}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
            {contractSaved.isZipResponse ? (
              <div className="px-6 py-4">
                <button
                  type="button"
                  onClick={() =>
                    downloadBlobAsFile(contractSaved.blob, contractSaved.filename)
                  }
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50"
                >
                  <Download className="w-4 h-4" />
                  Descargar contratos (.zip)
                </button>
              </div>
            ) : (
              <>
                <div className="px-6 py-4 flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    disabled={!contractSaved.pdfPath}
                    title={
                      contractSaved.pdfPath
                        ? "Abrir el PDF en una nueva pestaña"
                        : "Disponible cuando el servidor confirma la URL guardada"
                    }
                    onClick={() => {
                      if (contractSaved.pdfPath) {
                        void openStoragePdfInNewTab(
                          contractSaved.pdfPath,
                          organizationId
                        );
                      }
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Download className="w-4 h-4" />
                    Descargar contrato
                  </button>
                  <button
                    type="button"
                    disabled={!contractSaved.pdfPath}
                    title={
                      contractSaved.pdfPath
                        ? "Ver el PDF en el navegador"
                        : "Disponible cuando el servidor confirma la URL guardada"
                    }
                    onClick={() => {
                      if (contractSaved.pdfPath) {
                        void openStoragePdfInNewTab(
                          contractSaved.pdfPath,
                          organizationId
                        );
                      }
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Ver contrato
                  </button>
                </div>
                <div className="px-6 pb-2">
                  <button
                    type="button"
                    onClick={() => {
                      setContractSaved(null);
                      setReceiptsModal({
                        pdfBlob: contractSaved.blob,
                        title: "Contratos laborales",
                        downloadFilename: contractSaved.filename,
                      });
                    }}
                    className="text-sm font-medium text-tuvia-primary hover:underline"
                  >
                    Vista previa en la aplicación
                  </button>
                </div>
              </>
            )}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end">
              <PrimaryButton onClick={() => setContractSaved(null)}>Cerrar</PrimaryButton>
            </div>
          </div>
        </div>
      )}
      <EmptyPayrollConfirmModal
        open={emptyPayrollConfirmOpen}
        onCancel={() => {
          setEmptyPayrollConfirmOpen(false);
          setEmptyConfirmProjectId(null);
        }}
        onConfirm={() => {
          if (emptyConfirmProjectId) {
            void executeGenerate(true, emptyConfirmProjectId);
          }
        }}
        confirming={generating}
      />
      {contractModal && (() => {
        const py = contractModal.payroll;
        const workers = (py.items ?? [])
          .filter((it) => selectedItems.has(it.id) && it.worker?.id)
          .map((it) => ({
            workerId: it.worker!.id,
            workerName: it.worker!.name ?? "—",
            position: it.worker!.position ?? "",
            weeklySalary: Number(it.worker!.weeklySalary ?? 0),
            hasExistingContract: Boolean(it.contractPdfPath?.trim()),
          }));
        const weekStart = String(py.weekStart ?? "").slice(0, 10);
        const projectName = py.project?.name ?? "Nómina";
        return (
          <ContractGenerationModal
            payrollId={contractModal.payrollId}
            workers={workers}
            weekStart={weekStart}
            projectName={projectName}
            onClose={() => setContractModal(null)}
            onContractSaved={(payload) => {
              setContractModal(null);
              setContractSaved(payload);
            }}
          />
        );
      })()}
    </div>
  );
}
