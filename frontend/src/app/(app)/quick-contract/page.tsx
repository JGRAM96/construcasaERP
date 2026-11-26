"use client";

import { useEffect, useState } from "react";
import { FormField } from "@/components/ui/FormField";
import { WizardStep } from "@/components/ui/WizardStep";
import { apiClient } from "@/lib/apiClient";

const STEP_LABELS: Record<number, string> = {
  1: "Datos de la obra",
  2: "Datos del cliente",
  3: "Datos económicos",
};

type FormFieldItem = {
  field: string;
  label: string;
  type: string;
  required: boolean;
  step: number;
  placeholder: string | null;
};

export default function QuickContractPage() {
  const [formFields, setFormFields] = useState<FormFieldItem[]>([]);
  const [loadingForm, setLoadingForm] = useState(true);
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [loadingGenerate, setLoadingGenerate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadForm() {
      setLoadingForm(true);
      setError(null);
      try {
        const data = await apiClient.get<FormFieldItem[]>("/quick-contract/form");
        setFormFields(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error al cargar el formulario");
      } finally {
        setLoadingForm(false);
      }
    }
    loadForm();
  }, []);

  const fieldsByStep = formFields.reduce<Record<number, FormFieldItem[]>>((acc, f) => {
    if (!acc[f.step]) acc[f.step] = [];
    acc[f.step].push(f);
    return acc;
  }, {});

  const totalSteps = Object.keys(fieldsByStep).length
    ? Math.max(...Object.keys(fieldsByStep).map(Number))
    : 3;

  const steps = Array.from({ length: totalSteps }, (_, i) => ({
    label: STEP_LABELS[i + 1] ?? `Paso ${i + 1}`,
  }));

  const fieldsInCurrentStep = fieldsByStep[currentStep] ?? [];
  const progress = totalSteps > 0 ? (currentStep / totalSteps) * 100 : 0;

  const handlePreview = async () => {
    setLoadingPreview(true);
    setError(null);
    setPreviewText(null);
    try {
      const res = await apiClient.raw("/quick-contract/preview", {
        method: "POST",
        body: JSON.stringify({ data: formData }),
      });
      if (res.status === 403) {
        const err = await res.json().catch(() => ({})) as { message?: string };
        setError(err.message || "Necesitas actualizar tu plan para usar esta función.");
        return;
      }
      const { contractText } = await res.json();
      setPreviewText(contractText);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al generar vista previa");
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleGenerate = async () => {
    setLoadingGenerate(true);
    setError(null);
    try {
      const res = await apiClient.raw("/quick-contract/generate", {
        method: "POST",
        body: JSON.stringify({ data: formData }),
      });
      if (res.status === 403) {
        const err = await res.json().catch(() => ({})) as { message?: string };
        setError(err.message || "Necesitas actualizar tu plan para usar esta función.");
        return;
      }
      const contractId = res.headers.get("X-Contract-Id");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = contractId ? `${contractId}.pdf` : `contrato_rapido_${Date.now()}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al descargar el PDF");
    } finally {
      setLoadingGenerate(false);
    }
  };

  const inputClass =
    "w-full px-3 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-slate-500 focus:border-slate-500 outline-none transition text-sm";

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100">
          <div className="mb-5">
            <WizardStep
              steps={steps}
              currentStep={currentStep}
              onStepClick={(s) => setCurrentStep(s)}
            />
          </div>
          <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-tuvia-primary rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="p-6 space-y-5">
          {loadingForm ? (
            <p className="text-slate-500 text-sm py-8 text-center">Cargando formulario…</p>
          ) : (
            <>
              <h2 className="text-base font-semibold text-slate-800">
                {STEP_LABELS[currentStep] ?? `Paso ${currentStep}`}
              </h2>
              <div className="space-y-4">
                {fieldsInCurrentStep.map((f) => {
                  const isDate = f.type === "date";
                  return (
                    <FormField key={f.field} label={f.label} required={f.required}>
                      <input
                        type={isDate ? "date" : "text"}
                        className={inputClass}
                        value={formData[f.field] ?? ""}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            [f.field]: e.target.value,
                          }))
                        }
                        placeholder={f.placeholder ?? undefined}
                        required={f.required}
                      />
                    </FormField>
                  );
                })}
              </div>

              <div className="flex justify-between pt-6 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCurrentStep((s) => Math.max(1, s - 1))}
                  disabled={currentStep === 1}
                  className="px-4 py-2.5 text-slate-600 hover:text-slate-900 disabled:opacity-50 disabled:cursor-not-allowed font-medium text-sm"
                >
                  ← Anterior
                </button>
                {currentStep < totalSteps ? (
                  <button
                    type="button"
                    onClick={() => setCurrentStep((s) => s + 1)}
                    className="px-5 py-2.5 bg-tuvia-primary hover:bg-tuvia-primary/90 text-white font-medium rounded-lg text-sm transition"
                  >
                    Siguiente →
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handlePreview}
                      disabled={loadingPreview}
                      className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium rounded-xl text-sm transition disabled:opacity-50"
                    >
                      {loadingPreview ? "Generando…" : "Vista previa"}
                    </button>
                    <button
                      type="button"
                      onClick={handleGenerate}
                      disabled={loadingGenerate}
                      className="px-5 py-2.5 bg-tuvia-secondary hover:bg-tuvia-secondary/90 text-white font-medium rounded-lg text-sm transition disabled:opacity-50"
                    >
                      {loadingGenerate ? "Generando PDF…" : "Generar PDF"}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
              {error}
            </div>
          )}
        </div>
      </div>

      {previewText && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="bg-tuvia-light px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-semibold text-tuvia-dark">Vista previa del contrato</h2>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={loadingGenerate}
              className="px-4 py-2 bg-tuvia-secondary hover:bg-tuvia-secondary/90 text-white text-sm font-medium rounded-lg disabled:opacity-50"
            >
              {loadingGenerate ? "Descargando…" : "Descargar PDF"}
            </button>
          </div>
          <div className="max-h-[60vh] overflow-y-auto p-6 bg-tuvia-light">
            <div
              className="max-w-[800px] mx-auto bg-white p-10 text-tuvia-dark rounded-lg shadow-sm"
              style={{
                fontFamily: "'Times New Roman', Times, serif",
                lineHeight: 1.6,
              }}
            >
              {previewText.split(/\n\n+/).map((block, i) =>
                block.startsWith("## ") ? (
                  <h2 key={i} className="text-base font-bold text-tuvia-dark mt-8 first:mt-0">
                    {block.slice(3)}
                  </h2>
                ) : block.startsWith("### ") ? (
                  <h3 key={i} className="text-sm font-bold text-tuvia-dark mt-4">
                    {block.slice(4)}
                  </h3>
                ) : (
                  <p key={i} className="text-tuvia-dark leading-[1.6] text-justify">
                    {block.split("\n").map((line, j) => (
                      <span key={j}>
                        {line}
                        {j < block.split("\n").length - 1 && <br />}
                      </span>
                    ))}
                  </p>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
