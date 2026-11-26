"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQS = [
  {
    question: "¿Es un ERP o un sistema contable?",
    answer:
      "No. Es control operativo de obra: nómina, materiales y costos por proyecto. No reemplaza a tu contador; le da números limpios desde el campo.",
  },
  {
    question: "¿Cuánto tiempo toma implementarlo?",
    answer:
      "Un día hábil. Cargamos tu información, configuramos tus obras y tu equipo opera al día siguiente.",
  },
  {
    question: "¿Qué incluye el control de nómina?",
    answer:
      "Registro semanal de asistencia, cálculo de nómina por obra y regla mexicana de sexto día: si el trabajador asiste 6 días, se pagan 7 días.",
  },
  {
    question: "¿Los materiales impactan el costo de obra?",
    answer:
      "Sí. Los pedidos de materiales tienen estados, compra registrada, facturas enlazadas y movimientos que alimentan el costo del proyecto.",
  },
  {
    question: "¿Se puede usar desde el celular?",
    answer:
      "Sí. Funciona desde el navegador de cualquier celular. No necesitas descargar una app ni tener computadora.",
  },
  {
    question: "¿Mi maestro de obras o capturista puede usarlo?",
    answer:
      "Sí. La interfaz está pensada para gente de obra. No necesitas experiencia con software.",
  },
  {
    question: "¿Mis datos y usuarios están separados por empresa?",
    answer:
      "Sí. Tuvia trabaja por organización: tus obras, usuarios, roles y permisos viven dentro del contexto de tu empresa.",
  },
  {
    question: "¿Puedo cancelar en cualquier momento?",
    answer:
      "Sí. No hay permanencia ni penalizaciones. Si Tuvia no te funciona, cancelas y puedes exportar tu información antes de hacerlo.",
  },
  {
    question: "¿Sirve para generar contratos laborales y de obra?",
    answer:
      "Sí. Tuvia genera contratos desde plantillas y permite resguardar documentos firmados. No sustituye asesoría legal ni custodia de firma electrónica avanzada.",
  },
];

export function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section
      id="preguntas"
      className="scroll-mt-20 bg-slate-50 px-4 py-20 sm:px-6 sm:py-28"
    >
      <div className="mx-auto max-w-3xl">
        <h2 className="text-center text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Preguntas frecuentes
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-center text-lg text-slate-600">
          Si no encuentras tu respuesta, escríbenos por WhatsApp y te
          respondemos directo.
        </p>

        <div className="mt-12 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white shadow-sm">
          {FAQS.map((faq, i) => {
            const isOpen = openIndex === i;
            return (
              <div key={faq.question}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition hover:bg-slate-50"
                >
                  <span className="text-base font-semibold text-slate-900">
                    {faq.question}
                  </span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <div
                  className={`grid transition-all duration-200 ${
                    isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-6 pb-5 text-sm leading-relaxed text-slate-600">
                      {faq.answer}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
