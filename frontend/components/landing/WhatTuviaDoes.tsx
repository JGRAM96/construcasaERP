"use client";

import {
  BarChart3,
  Boxes,
  ClipboardCheck,
  FileText,
  HardHat,
  UsersRound,
  WalletCards,
} from "lucide-react";
import { RevealOnScroll } from "./RevealOnScroll";

const DOES = [
  {
    icon: HardHat,
    title: "Control de obras",
    body: "Da de alta proyectos, responsables y datos clave para que cada costo quede ligado a una obra.",
  },
  {
    icon: UsersRound,
    title: "Personal y asistencia",
    body: "Asigna trabajadores a obra y registra asistencia semanal de lunes a sábado.",
  },
  {
    icon: WalletCards,
    title: "Nómina por obra",
    body: "Genera nómina semanal desde asistencia, con regla mexicana de 6 días asistidos igual a 7 días pagados.",
  },
  {
    icon: Boxes,
    title: "Materiales y facturas",
    body: "Controla pedidos, estados, compras y facturas para reflejar el costo real de materiales.",
  },
  {
    icon: ClipboardCheck,
    title: "Subcontratos y pagos",
    body: "Registra subcontratos, pagos y recibos para que también entren al costo del proyecto.",
  },
  {
    icon: FileText,
    title: "Contratos y recibos",
    body: "Genera documentos desde plantillas y resguarda PDFs firmados cuando tu plan lo permite.",
  },
  {
    icon: BarChart3,
    title: "Reportes financieros",
    body: "En planes con finanzas, consulta costos, utilidad y reportes por proyecto o de forma global.",
  },
];

const NOT_DOES = [
  "No reemplaza a tu contador ni presenta impuestos.",
  "No es CFDI, IMSS ni nómina fiscal oficial.",
  "No es un ERP pesado: está enfocado en operación y costos de obra.",
];

export function WhatTuviaDoes() {
  return (
    <section className="bg-slate-50 px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <RevealOnScroll className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-tuvia-primary">
            Qué hace Tuvia exactamente
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Convierte la operación diaria de obra en costos claros
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-slate-600">
            Tuvia conecta lo que pasa en campo con lo que necesitas revisar en oficina:
            personal, nómina, materiales, subcontratos, documentos y reportes.
          </p>
        </RevealOnScroll>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {DOES.map(({ icon: Icon, title, body }, index) => (
            <RevealOnScroll key={title} delay={index * 60} variant="fade-up">
              <div className="h-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-slate-300 hover:shadow-md">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-tuvia-primary/10 text-tuvia-primary ring-1 ring-tuvia-primary/10">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
              </div>
            </RevealOnScroll>
          ))}
        </div>

        <RevealOnScroll className="mt-10 rounded-2xl border border-amber-200 bg-amber-50 p-6" delay={120}>
          <p className="text-sm font-semibold uppercase tracking-wide text-amber-800">
            Lo que no pretende ser
          </p>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {NOT_DOES.map((item) => (
              <p key={item} className="text-sm leading-relaxed text-amber-900">
                {item}
              </p>
            ))}
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}
