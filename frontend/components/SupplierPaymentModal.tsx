"use client";

import { useState, useEffect, useMemo } from "react";
import { X, AlertCircle } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { FormField } from "@/components/ui/FormField";

type Props = {
  purchaseOrderId: string;
  /** Proveedor de la compra; si falta, el usuario elige en el modal */
  purchaseSupplierId: string | null;
  suppliers: Array<{ id: string; name: string }>;
  /** Pendiente permitido por API; null = desconocido */
  pendingAmount: number | null;
  orderTotal: number | null;
  totalPaid: number;
  onConfirm: (payload: {
    amount: number;
    concept: string | null;
    paymentDateIso: string;
    supplierId: string;
    receiptBase64: string | null;
    receiptContentType: string | null;
  }) => Promise<void>;
  onCancel: () => void;
  submitting: boolean;
  error?: string | null;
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

function todayInputDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function dateLocalToNoonIso(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return new Date().toISOString();
  return new Date(y, m - 1, d, 12, 0, 0, 0).toISOString();
}

function formatMxMoney(n: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 2,
  }).format(n);
}

export function SupplierPaymentModal({
  purchaseOrderId,
  purchaseSupplierId,
  suppliers,
  pendingAmount,
  orderTotal,
  totalPaid,
  onConfirm,
  onCancel,
  submitting,
  error,
}: Props) {
  const [amount, setAmount] = useState("");
  const [concept, setConcept] = useState("");
  const [paymentDate, setPaymentDate] = useState(todayInputDate);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [supplierId, setSupplierId] = useState(purchaseSupplierId ?? "");

  useEffect(() => {
    setSupplierId(purchaseSupplierId ?? "");
  }, [purchaseSupplierId, purchaseOrderId]);

  const amountNum = parseFloat(amount.replace(",", ".")) || 0;
  const maxPay =
    pendingAmount != null && Number.isFinite(pendingAmount)
      ? Math.max(0, pendingAmount)
      : null;

  const overMax = maxPay != null && amountNum > maxPay + 1e-9;
  const hasSupplier = supplierId.trim().length > 0;
  const canSubmit =
    amountNum > 0 &&
    !overMax &&
    hasSupplier &&
    (maxPay == null || maxPay > 0);

  const hint = useMemo(() => {
    if (maxPay != null && maxPay <= 0) {
      return "No hay saldo pendiente por pagar en este pedido.";
    }
    if (pendingAmount == null && orderTotal == null) {
      return "Aún no hay total de pedido definido (compra o facturas). No se puede registrar un pago.";
    }
    return null;
  }, [maxPay, pendingAmount, orderTotal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;

    let receiptBase64: string | null = null;
    let receiptContentType: string | null = null;
    if (receiptFile) {
      receiptBase64 = await fileToBase64(receiptFile);
      receiptContentType = receiptFile.type || "application/octet-stream";
    }

    await onConfirm({
      amount: maxPay != null ? Math.min(amountNum, maxPay) : amountNum,
      concept: concept.trim() || null,
      paymentDateIso: dateLocalToNoonIso(paymentDate),
      supplierId: supplierId.trim(),
      receiptBase64,
      receiptContentType,
    });
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-md max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-tuvia-dark">
            Registrar pago a proveedor
          </h2>
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-lg text-tuvia-dark/60 hover:bg-slate-100"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-sm space-y-1.5 mb-4">
          <div className="flex justify-between gap-2">
            <span className="text-tuvia-dark/60">Total pedido</span>
            <span className="font-medium tabular-nums text-tuvia-dark">
              {orderTotal != null ? formatMxMoney(orderTotal) : "—"}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-tuvia-dark/60">Pagado</span>
            <span className="font-medium tabular-nums text-tuvia-dark">
              {formatMxMoney(totalPaid)}
            </span>
          </div>
          <div className="flex justify-between gap-2 pt-1 border-t border-slate-200/80">
            <span className="text-tuvia-dark/70 font-medium">Pendiente</span>
            <span
              className={`font-semibold tabular-nums ${
                maxPay != null && maxPay <= 0
                  ? "text-emerald-700"
                  : "text-tuvia-dark"
              }`}
            >
              {maxPay != null ? formatMxMoney(maxPay) : "—"}
            </span>
          </div>
        </div>

        {hint && (
          <div className="flex gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm mb-4">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p>{hint}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
          {!purchaseSupplierId && (
            <FormField label="Proveedor" required>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                required
              >
                <option value="">Selecciona proveedor</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-tuvia-dark/50 mt-1">
                Debe coincidir con el proveedor asignado al registrar la compra,
                cuando exista.
              </p>
            </FormField>
          )}

          <FormField label="Monto (MXN)" required>
            <input
              type="number"
              step="0.01"
              min="0"
              max={maxPay != null ? maxPay : undefined}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={`w-full rounded-lg border px-3 py-2 text-sm tabular-nums ${
                overMax
                  ? "border-red-400 bg-red-50/50 ring-1 ring-red-200"
                  : "border-slate-200"
              }`}
              placeholder="0.00"
            />
            {maxPay != null && maxPay > 0 && (
              <p className="text-xs text-tuvia-dark/50 mt-1">
                Máximo: {formatMxMoney(maxPay)}
              </p>
            )}
            {overMax && (
              <p className="text-xs text-red-600 mt-1 font-medium">
                El monto no puede superar el pendiente ({formatMxMoney(maxPay!)}
                ).
              </p>
            )}
          </FormField>

          <FormField label="Concepto (opcional)">
            <input
              type="text"
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              placeholder="Ej. Anticipo, transferencia"
            />
          </FormField>

          <FormField label="Fecha del pago" required>
            <input
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              required
            />
          </FormField>

          <FormField label="Comprobante (PDF o imagen)">
            <div className="border border-slate-200 border-dashed rounded-lg p-4 text-center">
              <input
                type="file"
                accept=".pdf,application/pdf,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                className="hidden"
                id={`supplier-receipt-${purchaseOrderId}`}
              />
              <label
                htmlFor={`supplier-receipt-${purchaseOrderId}`}
                className="cursor-pointer block text-sm text-tuvia-dark/70"
              >
                {receiptFile ? (
                  <span>
                    {receiptFile.name}{" "}
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.preventDefault();
                        setReceiptFile(null);
                      }}
                      className="text-red-600 hover:underline"
                    >
                      Quitar
                    </button>
                  </span>
                ) : (
                  "Arrastra o haz clic para subir PDF, JPG, PNG o WebP"
                )}
              </label>
            </div>
          </FormField>

          <div className="flex gap-3 pt-2">
            <PrimaryButton
              type="submit"
              disabled={!canSubmit || submitting}
              className={!canSubmit ? "opacity-50" : ""}
            >
              {submitting ? "Guardando…" : "Registrar pago"}
            </PrimaryButton>
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50"
            >
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
