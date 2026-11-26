"use client";

import {
  memo,
  useState,
  useEffect,
  useId,
  type KeyboardEvent,
  type Ref,
} from "react";
import { MessageSquare } from "lucide-react";

const PREVIEW_CHARS = 44;

type Props = {
  value: string;
  onChange: (next: string) => void;
  disabled: boolean;
  /** Foco de navegación en grilla (teclado) */
  actionButtonRef?: Ref<HTMLButtonElement | null>;
  onActionButtonKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void;
  /** Atributos data-nav-* en el botón de acción (foco/Resaltado de celda) */
  navData?: { col: number; row: number; gridId: string };
};

/**
 * Celda de comentarios: vista compacta + modal para texto largo (sin re-renderizar todo el grid en cada tecla del modal).
 */
export const PayrollItemNotesCell = memo(function PayrollItemNotesCell({
  value,
  onChange,
  disabled,
  actionButtonRef,
  onActionButtonKeyDown,
  navData,
}: Props) {
  const textareaId = useId();
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (expanded) {
      setDraft(value);
    }
  }, [expanded, value]);

  const hasText = value.trim().length > 0;
  const preview =
    value.length > PREVIEW_CHARS
      ? `${value.slice(0, PREVIEW_CHARS)}…`
      : value;

  const commitAndClose = () => {
    onChange(draft);
    setExpanded(false);
  };

  return (
    <>
      <div className="flex w-full min-w-0 max-w-full flex-col gap-0.5 py-0.5">
        <div className="flex items-start gap-1">
          {hasText ? (
            <MessageSquare
              className="w-3.5 h-3.5 text-tuvia-primary shrink-0 mt-0.5"
              aria-hidden
            />
          ) : null}
          <span
            className="text-xs text-tuvia-dark/75 line-clamp-2 break-words text-left"
            title={hasText ? value : undefined}
          >
            {hasText ? preview : "—"}
          </span>
        </div>
        {!disabled ? (
          <button
            ref={actionButtonRef}
            type="button"
            onClick={() => setExpanded(true)}
            onKeyDown={onActionButtonKeyDown}
            data-nav-col={navData?.col}
            data-nav-row={navData?.row}
            data-nav-grid={navData?.gridId}
            className="text-xs font-medium text-tuvia-primary hover:underline text-left w-fit"
          >
            {hasText ? "Editar" : "Agregar"}
          </button>
        ) : null}
      </div>

      {expanded ? (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payroll-notes-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setExpanded(false);
          }}
        >
          <div
            className="bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[85vh] flex flex-col border border-slate-200"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="px-4 pt-4 pb-2 border-b border-slate-100 shrink-0">
              <h3 id="payroll-notes-title" className="text-sm font-semibold text-tuvia-dark">
                Comentarios
              </h3>
              <p className="text-xs text-tuvia-dark/55 mt-0.5">
                Opcional. Texto largo se puede desplazar dentro del cuadro.
              </p>
            </div>
            <div className="p-4 flex-1 min-h-0 flex flex-col">
              <textarea
                id={textareaId}
                className="w-full min-h-[140px] max-h-[min(50vh,320px)] rounded-md border border-slate-200 px-3 py-2 text-sm text-tuvia-dark resize-y focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    setExpanded(false);
                  }
                }}
                placeholder="Notas por concepto…"
                disabled={disabled}
              />
            </div>
            <div className="px-4 py-3 border-t border-slate-100 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                className="px-3 py-1.5 text-sm rounded-md border border-slate-200 text-tuvia-dark hover:bg-slate-50"
                onClick={() => setExpanded(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="px-3 py-1.5 text-sm rounded-md bg-tuvia-primary text-white hover:bg-tuvia-primary/90"
                onClick={commitAndClose}
              >
                Aplicar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
});
