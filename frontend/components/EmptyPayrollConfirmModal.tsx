"use client";

import { PrimaryButton } from "@/components/ui/PrimaryButton";

type Props = {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  confirming: boolean;
};

/**
 * Confirmación explícita antes de generar nómina en $0 o sin trabajadores.
 */
export function EmptyPayrollConfirmModal({
  open,
  onCancel,
  onConfirm,
  confirming,
}: Props) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        className="bg-white rounded-lg shadow-lg w-full max-w-md p-6 space-y-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="empty-payroll-title"
      >
        <h2
          id="empty-payroll-title"
          className="text-lg font-semibold text-tuvia-dark"
        >
          Confirmar nómina vacía
        </h2>
        <p className="text-sm text-tuvia-dark/80">
          Esta nómina se generará en $0. ¿Deseas continuar?
        </p>
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={confirming}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <PrimaryButton type="button" onClick={onConfirm} disabled={confirming}>
            {confirming ? "Generando…" : "Confirmar"}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}
