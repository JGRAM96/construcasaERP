"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { FormField } from "@/components/ui/FormField";
import { SecureStoragePdfLink } from "@/components/SecureStoragePdfLink";

type Props = {
  orderId: string;
  organizationId?: string | null;
  initialAmount?: number;
  initialInvoiceUrl?: string | null;
  suppliers: Array<{ id: string; name: string }>;
  initialSupplierId?: string;
  onConfirm: (
    totalAmount: number,
    invoiceBase64: string | null,
    existingFileUrl: string | null | undefined,
    supplierId: string | null
  ) => Promise<void>;
  onCancel: () => void;
  submitting: boolean;
  error?: string | null;
};

export function PurchaseModal({
  orderId,
  organizationId,
  initialAmount,
  initialInvoiceUrl,
  suppliers,
  initialSupplierId = "",
  onConfirm,
  onCancel,
  submitting,
  error,
}: Props) {
  const [totalAmount, setTotalAmount] = useState(
    initialAmount != null ? String(initialAmount) : ""
  );
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);
  const [supplierId, setSupplierId] = useState(initialSupplierId);

  useEffect(() => {
    if (initialAmount != null) setTotalAmount(String(initialAmount));
  }, [initialAmount]);

  useEffect(() => {
    setSupplierId(initialSupplierId ?? "");
  }, [initialSupplierId, orderId]);

  const amountNum = parseFloat(totalAmount) || 0;
  const canConfirm = amountNum > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirm) return;

    let base64: string | null = null;
    if (invoiceFile) {
      base64 = await fileToBase64(invoiceFile);
    }
    const existingFileUrl = !invoiceFile && initialInvoiceUrl ? initialInvoiceUrl : undefined;
    await onConfirm(amountNum, base64, existingFileUrl, supplierId.trim() || null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-md mx-4 p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-tuvia-dark">
            {initialAmount != null ? "Editar compra" : "Registrar compra"}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-lg text-tuvia-dark/60 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-tuvia-dark/70 mb-4">
          Al marcar este pedido como &quot;Comprado&quot; debes registrar el monto
          total y opcionalmente la factura.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
          <FormField label="Proveedor (opcional)">
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Sin asignar</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <p className="text-xs text-tuvia-dark/50 mt-1">
              Asigna proveedor para ver facturas agrupadas en Proveedores.
            </p>
          </FormField>

          <FormField label="Monto total (MXN)" required>
            <input
              type="number"
              step="0.01"
              min="0"
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              placeholder="0.00"
              required
            />
          </FormField>

          <FormField label="Factura (PDF)">
            <div className="border border-slate-200 border-dashed rounded-lg p-4 text-center">
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => setInvoiceFile(e.target.files?.[0] ?? null)}
                className="hidden"
                id={`invoice-${orderId}`}
              />
              <label
                htmlFor={`invoice-${orderId}`}
                className="cursor-pointer block text-sm text-tuvia-dark/70"
              >
                {invoiceFile ? (
                  <span>
                    {invoiceFile.name}{" "}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setInvoiceFile(null);
                      }}
                      className="text-red-600 hover:underline"
                    >
                      [x]
                    </button>
                  </span>
                ) : initialInvoiceUrl ? (
                  <span>
                    Documento actual adjunto{" "}
                    <SecureStoragePdfLink href={initialInvoiceUrl} organizationId={organizationId} className="text-tuvia-primary hover:underline">Ver</SecureStoragePdfLink>
                    {" · "}
                    Sube uno nuevo para reemplazar
                  </span>
                ) : (
                  "Arrastra o haz clic para subir PDF"
                )}
              </label>
            </div>
          </FormField>

          <div className="flex gap-3 pt-2">
            <PrimaryButton type="submit" disabled={!canConfirm || submitting}>
              {submitting ? "Guardando…" : "Confirmar"}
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
