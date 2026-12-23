"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { FormField } from "@/components/ui/FormField";

type Props = {
  orderId: string;
  /** true = primera factura (pedido pasa a facturado) */
  isFirstInvoice: boolean;
  suppliers: Array<{ id: string; name: string }>;
  onConfirm: (
    supplierId: string,
    totalAmount: number,
    invoiceBase64: string | null
  ) => Promise<void>;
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

export function OrderInvoiceModal({
  orderId,
  isFirstInvoice,
  suppliers,
  onConfirm,
  onCancel,
  submitting,
  error,
}: Props) {
  const [supplierId, setSupplierId] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);

  useEffect(() => {
    setSupplierId("");
    setTotalAmount("");
    setInvoiceFile(null);
  }, [orderId]);

  const amountNum = parseFloat(totalAmount.replace(",", ".")) || 0;
  const canSubmit = supplierId.trim().length > 0 && amountNum > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    let base64: string | null = null;
    if (invoiceFile) {
      base64 = await fileToBase64(invoiceFile);
    }
    await onConfirm(supplierId.trim(), amountNum, base64);
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-md max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-tuvia-dark">
            {isFirstInvoice ? "Registrar factura" : "Agregar factura"}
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

        <p className="text-sm text-tuvia-dark/70 mb-4">
          {isFirstInvoice
            ? "Registra la factura del proveedor. El pedido pasará a estado Facturado. Puedes añadir más facturas después."
            : "Añade otra factura vinculada a un proveedor. Las facturas anteriores no se modifican."}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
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
          </FormField>

          <FormField label="Monto factura (MXN)" required>
            <input
              type="number"
              step="0.01"
              min="0"
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              placeholder="0.00"
              required
            />
          </FormField>

          <FormField label="Archivo PDF (opcional)">
            <div className="border border-slate-200 border-dashed rounded-lg p-4 text-center">
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => setInvoiceFile(e.target.files?.[0] ?? null)}
                className="hidden"
                id={`order-inv-${orderId}`}
              />
              <label
                htmlFor={`order-inv-${orderId}`}
                className="cursor-pointer block text-sm text-tuvia-dark/70"
              >
                {invoiceFile ? (
                  <span>
                    {invoiceFile.name}{" "}
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.preventDefault();
                        setInvoiceFile(null);
                      }}
                      className="text-red-600 hover:underline"
                    >
                      Quitar
                    </button>
                  </span>
                ) : (
                  "Subir PDF de la factura"
                )}
              </label>
            </div>
          </FormField>

          <div className="flex gap-3 pt-2">
            <PrimaryButton type="submit" disabled={!canSubmit || submitting}>
              {submitting ? "Guardando…" : isFirstInvoice ? "Registrar" : "Agregar"}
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
