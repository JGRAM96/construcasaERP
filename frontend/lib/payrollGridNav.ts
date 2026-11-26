import type { FocusEvent, KeyboardEvent, MutableRefObject } from "react";

/** Columnas con foco en la grilla de lista: checkbox, docs, contrato, RFC, CURP, NSS, días, bono, desc, INFON, IMSS, comentarios */
export const PAYROLL_LIST_GRID_COLS = 12;

/** Detalle: RFC, CURP, NSS, documentos, días, bono, desc, INFON, IMSS, comentarios (obra / total no editan) */
export const PAYROLL_DETAIL_GRID_COLS = 10;

export type CellFocusPayload = { gridId: string; row: number; col: number };

export function setGridCellRef(
  store: MutableRefObject<Record<string, HTMLElement | null>>,
  gridId: string,
  row: number,
  col: number,
  el: HTMLElement | null
) {
  const k = `${gridId}|${row}|${col}`;
  if (el) store.current[k] = el;
  else delete store.current[k];
}

function getCell(
  store: MutableRefObject<Record<string, HTMLElement | null>>,
  gridId: string,
  row: number,
  col: number
): HTMLElement | null {
  return store.current[`${gridId}|${row}|${col}`] ?? null;
}

function isFocusable(el: HTMLElement | null): boolean {
  if (!el) return false;
  if (el.hasAttribute("disabled")) return false;
  if (el instanceof HTMLInputElement && el.disabled) return false;
  if (el instanceof HTMLButtonElement && el.disabled) return false;
  if (el.getAttribute("aria-disabled") === "true") return false;
  return true;
}

export function focusGridCell(
  store: MutableRefObject<Record<string, HTMLElement | null>>,
  gridId: string,
  row: number,
  col: number,
  options: {
    selectAll?: boolean;
    onCellFocused?: (p: CellFocusPayload) => void;
  } = {}
) {
  const { selectAll = true, onCellFocused } = options;
  const el = getCell(store, gridId, row, col);
  if (!isFocusable(el)) return;
  el!.focus();
  if (selectAll && el instanceof HTMLInputElement && el.type !== "checkbox") {
    el.select();
  }
  onCellFocused?.({ gridId, row, col });
  try {
    el!.scrollIntoView({ block: "nearest", inline: "nearest" });
  } catch {
    /* no-op for test envs */
  }
}

function shouldDeferArrowToInput(t: EventTarget, key: string): boolean {
  if (!(t instanceof HTMLInputElement)) return false;
  if (t.type === "checkbox") return false;
  if (key !== "ArrowLeft" && key !== "ArrowRight") return false;
  const start = t.selectionStart ?? 0;
  const end = t.selectionEnd ?? 0;
  if (start !== end) return true;
  const len = t.value.length;
  if (key === "ArrowLeft" && start > 0) return true;
  if (key === "ArrowRight" && start < len) return true;
  return false;
}

type GridNavOpts = {
  gridId: string;
  row: number;
  col: number;
  totalRows: number;
  totalCols: number;
  store: MutableRefObject<Record<string, HTMLElement | null>>;
  onCellFocused?: (p: CellFocusPayload) => void;
};

const focusOpts = (o: GridNavOpts) => ({
  onCellFocused: o.onCellFocused,
  selectAll: true as const,
});

function runArrowNavigation(e: KeyboardEvent, o: GridNavOpts) {
  const { gridId, row, col, totalRows, totalCols, store } = o;
  const key = e.key;
  if (key === "ArrowDown" && row + 1 < totalRows) {
    e.preventDefault();
    focusGridCell(store, gridId, row + 1, col, focusOpts(o));
  } else if (key === "ArrowUp" && row - 1 >= 0) {
    e.preventDefault();
    focusGridCell(store, gridId, row - 1, col, focusOpts(o));
  } else if (key === "ArrowRight" && col + 1 < totalCols) {
    e.preventDefault();
    focusGridCell(store, gridId, row, col + 1, focusOpts(o));
  } else if (key === "ArrowLeft" && col - 1 >= 0) {
    e.preventDefault();
    focusGridCell(store, gridId, row, col - 1, focusOpts(o));
  }
}

/**
 * Navegación estilo hoja: Enter, Shift+Enter, Tab, flechas, sin orden DOM.
 * Tab / Shift+Tab: columna siguiente/anterior; en el borde, no hace nada.
 */
function handleGridKeyDown(e: KeyboardEvent, o: GridNavOpts) {
  const t = e.currentTarget;
  if (e.key === "Tab") {
    e.preventDefault();
    if (e.shiftKey) {
      if (o.col > 0) {
        focusGridCell(o.store, o.gridId, o.row, o.col - 1, focusOpts(o));
      }
    } else {
      if (o.col < o.totalCols - 1) {
        focusGridCell(o.store, o.gridId, o.row, o.col + 1, focusOpts(o));
      }
    }
    return;
  }
  if (e.key === "Enter" && e.shiftKey) {
    if (t instanceof HTMLTextAreaElement) return;
    e.preventDefault();
    if (o.row - 1 >= 0) {
      focusGridCell(o.store, o.gridId, o.row - 1, o.col, focusOpts(o));
    }
    return;
  }
  if (e.key === "Enter" && !e.shiftKey) {
    if (t instanceof HTMLTextAreaElement) return;
    e.preventDefault();
    if (o.row + 1 < o.totalRows) {
      focusGridCell(o.store, o.gridId, o.row + 1, o.col, focusOpts(o));
    }
    return;
  }
  if (!e.key.startsWith("Arrow")) return;

  if (shouldDeferArrowToInput(t, e.key)) {
    return;
  }

  if (
    e.key === "ArrowLeft" ||
    e.key === "ArrowRight" ||
    e.key === "ArrowUp" ||
    e.key === "ArrowDown"
  ) {
    runArrowNavigation(e, o);
  }
}

export function handlePayrollListGridKeyDown(
  e: KeyboardEvent,
  options: {
    gridId: string;
    row: number;
    col: number;
    totalRows: number;
    store: MutableRefObject<Record<string, HTMLElement | null>>;
    onCellFocused?: (p: CellFocusPayload) => void;
  }
) {
  handleGridKeyDown(e, { ...options, totalCols: PAYROLL_LIST_GRID_COLS });
}

export function handlePayrollDetailGridKeyDown(
  e: KeyboardEvent,
  options: {
    gridId: string;
    row: number;
    col: number;
    totalRows: number;
    store: MutableRefObject<Record<string, HTMLElement | null>>;
    onCellFocused?: (p: CellFocusPayload) => void;
  }
) {
  handleGridKeyDown(e, { ...options, totalCols: PAYROLL_DETAIL_GRID_COLS });
}

export function focusSelectInput(e: FocusEvent<HTMLInputElement>) {
  if (e.target.type === "checkbox") return;
  e.target.select();
}

/** Focus desde clic: sin depender de focusGridCell (mismo aviso a UI). */
export function createGridInputFocusHandler(
  onCellFocused: ((p: CellFocusPayload) => void) | undefined,
  gridId: string,
  row: number,
  col: number
) {
  if (!onCellFocused) return undefined;
  return () => onCellFocused({ gridId, row, col });
}
