"use client";

import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { Plus, X } from "lucide-react";
import { apiClient, createIdempotencySlot } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { useUserRole } from "@/hooks/useUserRole";
import { useVisualViewportBottomPadding } from "@/hooks/useVisualViewportPadding";
import { FormField } from "@/components/ui/FormField";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { MaterialAutocomplete } from "@/components/MaterialAutocomplete";

export type OrderFormItem = {
  materialName: string;
  unit: string;
  quantity: string;
  note: string;
};

export const emptyOrderFormItem = (): OrderFormItem => ({
  materialName: "",
  unit: "",
  quantity: "",
  note: "",
});

function scrollFieldIntoView(e: React.FocusEvent<HTMLElement>) {
  const el = e.target;
  requestAnimationFrame(() => {
    el.scrollIntoView({ block: "center", behavior: "smooth" });
  });
}

type OrderFormProps = {
  projectId: string;
  variant: "desktop" | "mobile";
  onSuccess: () => void | Promise<void>;
  onCancel: () => void;
};

export function OrderForm({
  projectId,
  variant,
  onSuccess,
  onCancel,
}: OrderFormProps) {
  const { organizationId } = useUserRole();
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const keyboardPad = useVisualViewportBottomPadding();

  const [items, setItems] = useState<OrderFormItem[]>([emptyOrderFormItem()]);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [idempotency] = useState(createIdempotencySlot);
  const firstMaterialRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (variant !== "mobile") return;
    const t = window.setTimeout(() => {
      const input = firstMaterialRef.current?.querySelector("input");
      input?.focus();
    }, 100);
    return () => window.clearTimeout(t);
  }, [variant]);

  const addItemRow = () => {
    setItems((prev) => [...prev, emptyOrderFormItem()]);
  };

  const removeItemRow = (index: number) => {
    setItems((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)
    );
  };

  const updateItem = (index: number, field: keyof OrderFormItem, value: string) => {
    setItems((prev) =>
      prev.map((it, i) => (i === index ? { ...it, [field]: value } : it))
    );
  };

  const handleMaterialSelect = (index: number, material: string, unit: string) => {
    setItems((prev) =>
      prev.map((it, i) =>
        i === index ? { ...it, materialName: material, unit } : it
      )
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = items.filter(
      (i) =>
        i.materialName.trim() &&
        i.unit.trim() &&
        Number(i.quantity) > 0
    );
    if (valid.length === 0) {
      setError(
        "Debes añadir al menos una línea con material, unidad y cantidad válida."
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        items: valid.map((i) => ({
          materialName: i.materialName.trim(),
          unit: i.unit.trim(),
          quantity: Number(i.quantity),
          note: i.note.trim() || undefined,
        })),
        notes: notes.trim() || undefined,
      };
      await apiClient.post(`/projects/${projectId}/orders`, payload, { ...opts, idempotency });
      setItems([emptyOrderFormItem()]);
      setNotes("");
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al crear pedido");
    } finally {
      setSubmitting(false);
    }
  };

  const materialAutocompleteMobileProps = useCallback(
    (isFirst: boolean) =>
      variant === "mobile"
        ? {
            autoFocus: isFirst,
            dropdownFullWidth: true,
            onInputFocus: scrollFieldIntoView,
            inputClassName: "py-2.5",
          }
        : {},
    [variant]
  );

  if (variant === "mobile") {
    return (
      <form
        onSubmit={handleSubmit}
        className="flex min-h-0 w-full flex-1 flex-col bg-white"
      >
        <div
          className="flex-1 overflow-y-auto px-3 py-2"
          style={{
            paddingBottom: `calc(5.75rem + ${keyboardPad}px + env(safe-area-inset-bottom, 0px))`,
          }}
        >
          {error && (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <label className="mb-1 block text-xs font-medium text-tuvia-dark/70">
            Notas del pedido <span className="text-tuvia-dark/50">(opcional)</span>
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onFocus={scrollFieldIntoView}
            className="mb-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[56px]"
            placeholder="Notas generales…"
            rows={2}
          />

          <p className="mb-2 text-sm font-semibold text-tuvia-dark">Materiales</p>

          <div className="space-y-5">
            {items.map((item, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium text-tuvia-dark/60">
                    Línea {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItemRow(idx)}
                    disabled={items.length <= 1}
                    className="rounded p-1.5 text-tuvia-dark/50 hover:bg-white hover:text-red-600 disabled:opacity-40"
                    title="Quitar línea"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-tuvia-dark">
                    Material *
                  </label>
                  <div ref={idx === 0 ? firstMaterialRef : undefined}>
                    <MaterialAutocomplete
                      value={item.materialName}
                      unitValue={item.unit}
                      onChange={(m, u) => handleMaterialSelect(idx, m, u)}
                      placeholder="Buscar o escribir"
                      {...materialAutocompleteMobileProps(idx === 0)}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-tuvia-dark">
                    Unidad *
                  </label>
                  <input
                    type="text"
                    value={item.unit}
                    onChange={(e) => updateItem(idx, "unit", e.target.value)}
                    onFocus={scrollFieldIntoView}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
                    placeholder="bulto, m³, pza…"
                    autoComplete="off"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-tuvia-dark">
                    Cantidad *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    value={item.quantity}
                    onChange={(e) => updateItem(idx, "quantity", e.target.value)}
                    onFocus={scrollFieldIntoView}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-tuvia-dark">
                    Nota <span className="text-tuvia-dark/50">(opcional)</span>
                  </label>
                  <input
                    type="text"
                    value={item.note}
                    onChange={(e) => updateItem(idx, "note", e.target.value)}
                    onFocus={scrollFieldIntoView}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
                    placeholder="Detalle de la línea"
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addItemRow}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 py-3 text-sm font-medium text-tuvia-primary hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
            Añadir línea
          </button>
        </div>

        <div
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white px-3 py-2 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]"
          style={{
            paddingBottom: `max(0.5rem, env(safe-area-inset-bottom, 0px))`,
          }}
        >
          <div className="mx-auto flex max-w-lg gap-2">
            <PrimaryButton
              type="submit"
              disabled={submitting}
              className="min-h-[48px] flex-1"
            >
              {submitting ? "Guardando…" : "Crear pedido"}
            </PrimaryButton>
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="min-h-[48px] flex-1 rounded-lg border border-slate-200 text-sm font-medium text-tuvia-dark hover:bg-slate-50 disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      </form>
    );
  }

  /* —— Desktop: modal / ancho; en viewport estrecho apilado (solo CSS) —— */
  const lineInputClass =
    "h-12 w-full rounded-lg border border-slate-200 px-3 text-base md:h-auto md:rounded md:px-2 md:py-1.5 md:text-sm";

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div className="min-h-0 flex-1 overflow-y-auto max-h-screen pb-2">
        {error && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <FormField label="Notas">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="min-h-[60px] w-full rounded-lg border border-slate-200 px-3 py-2 text-base md:text-sm"
            placeholder="Notas generales del pedido (opcional)"
          />
        </FormField>

        <FormField label="Materiales" required>
          <div className="overflow-visible rounded-lg border border-slate-200">
            <div className="hidden border-b border-slate-200 bg-slate-50 px-2 py-2 text-sm font-medium text-tuvia-dark md:grid md:grid-cols-12 md:gap-2">
              <div className="md:col-span-5">Material *</div>
              <div className="md:col-span-2">Unidad *</div>
              <div className="md:col-span-2">Cantidad *</div>
              <div className="md:col-span-2">Nota</div>
              <div className="md:col-span-1" />
            </div>
            <div className="divide-y divide-slate-100">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-3 p-3 md:grid-cols-12 md:items-start md:gap-2 md:px-2 md:py-2"
                >
                  <div className="min-w-0 md:col-span-5">
                    <label className="mb-1 block text-xs font-medium text-tuvia-dark md:hidden">
                      Material *
                    </label>
                    <MaterialAutocomplete
                      value={item.materialName}
                      unitValue={item.unit}
                      onChange={(m, u) => handleMaterialSelect(idx, m, u)}
                      placeholder="Buscar o escribir"
                      dropdownInline
                      inputClassName="h-12 text-base md:h-auto md:py-2 md:text-sm"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-tuvia-dark md:hidden">
                      Unidad *
                    </label>
                    <input
                      type="text"
                      value={item.unit}
                      onChange={(e) =>
                        updateItem(idx, "unit", e.target.value)
                      }
                      className={lineInputClass}
                      placeholder="bulto, m³…"
                      autoComplete="off"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-tuvia-dark md:hidden">
                      Cantidad *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      inputMode="decimal"
                      value={item.quantity}
                      onChange={(e) =>
                        updateItem(idx, "quantity", e.target.value)
                      }
                      className={`${lineInputClass} tabular-nums`}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-tuvia-dark md:hidden">
                      Nota
                    </label>
                    <input
                      type="text"
                      value={item.note}
                      onChange={(e) =>
                        updateItem(idx, "note", e.target.value)
                      }
                      className={lineInputClass}
                      placeholder="Opcional"
                    />
                  </div>
                  <div className="flex justify-end md:col-span-1 md:justify-center md:pt-1">
                    <button
                      type="button"
                      onClick={() => removeItemRow(idx)}
                      disabled={items.length <= 1}
                      className="rounded p-1.5 text-tuvia-dark/60 hover:bg-slate-100 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                      title="Quitar línea"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </FormField>

        <button
          type="button"
          onClick={addItemRow}
          className="mt-2 text-sm font-medium text-tuvia-primary hover:underline md:mt-0"
        >
          + Añadir línea
        </button>
      </div>

      <div
        className="sticky bottom-0 z-10 mt-auto flex shrink-0 flex-col gap-3 border-t border-slate-200 bg-white pt-3 sm:flex-row sm:items-center"
        style={{
          paddingBottom: `max(0.75rem, env(safe-area-inset-bottom, 0px))`,
        }}
      >
        <PrimaryButton
          type="submit"
          disabled={submitting}
          className="min-h-12 w-full sm:min-h-0 sm:w-auto"
        >
          {submitting ? "Guardando…" : "Crear pedido"}
        </PrimaryButton>
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="min-h-12 w-full rounded-lg border border-slate-200 px-4 text-base font-medium hover:bg-slate-50 disabled:opacity-50 sm:min-h-0 sm:w-auto sm:py-2.5 sm:text-sm"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
