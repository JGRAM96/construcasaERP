"use client";

import { AlertCircle, FileSpreadsheet, Wallet, UserX } from "lucide-react";

const ITEMS = [
  {
    icon: Wallet,
    title: "No sabes cuánto te cuesta realmente una obra",
    body: "Los números viven en correos, WhatsApp y archivos sueltos. La utilidad real es una suposición.",
  },
  {
    icon: AlertCircle,
    title: "Pagas nómina sin saber si estás ganando",
    body: "Semana a semana sales de caja sin conectar mano de obra con margen del proyecto.",
  },
  {
    icon: FileSpreadsheet,
    title: "Excel no escala cuando creces",
    body: "Más obras y más personas = más errores, versiones duplicadas y cero visibilidad única.",
  },
  {
    icon: UserX,
    title: "Errores humanos en costos",
    body: "Una captura mal hecha o un material sin registrar puede comerse el margen de toda la obra.",
  },
];

export function LandingPain() {
  return (
    <section id="problema" className="scroll-mt-20 border-y border-slate-100 bg-white px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-center text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          El dolor real en la obra
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-lg text-slate-600">
          No es falta de esfuerzo: es falta de un solo lugar donde viva la economía de tus proyectos.
        </p>
        <div className="mt-14 grid gap-5 sm:grid-cols-2">
          {ITEMS.map(({ icon: Icon, title, body }) => (
            <div
              key={title}
              className="group rounded-2xl border border-slate-200/80 bg-slate-50/50 p-6 transition hover:border-slate-300 hover:bg-white hover:shadow-md"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600 ring-1 ring-red-100">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 leading-relaxed text-slate-600">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
