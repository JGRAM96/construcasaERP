"use client";

import {
  AlertCircle,
  FileSpreadsheet,
  Wallet,
  UserX,
  Clock,
  ShieldAlert,
} from "lucide-react";
import { RevealOnScroll } from "./RevealOnScroll";

const ITEMS = [
  {
    icon: AlertCircle,
    title: "El corte de nómina del lunes se vuelve una persecución",
    body: "Asistencias por WhatsApp, capturas incompletas, ajustes de último minuto y trabajadores esperando respuesta. Cada semana pierdes horas antes de saber cuánto vas a pagar.",
  },
  {
    icon: Wallet,
    title: "Terminas la obra sin saber si realmente ganaste",
    body: "Pagaste mano de obra, materiales y subcontratos durante semanas, pero la utilidad real aparece hasta el cierre, cuando ya no hay mucho que corregir.",
  },
  {
    icon: FileSpreadsheet,
    title: "Excel y WhatsApp ya no aguantan otra obra más",
    body: "Más obras y más gente significan archivos duplicados, mensajes perdidos y números que nadie puede defender con seguridad.",
  },
  {
    icon: UserX,
    title: "Un material sin registrar se come el margen",
    body: "Una compra olvidada, una factura suelta o un pedido mal asignado puede cambiar el resultado de la obra sin que lo notes a tiempo.",
  },
  {
    icon: Clock,
    title: "Pierdes tiempo juntando información en vez de dirigir",
    body: "El corte de nómina, el resumen de compras y el reporte al cliente se arman a mano. Llegan tarde y nadie confía por completo en los números.",
  },
  {
    icon: ShieldAlert,
    title: "Las aclaraciones con subcontratistas dependen de la memoria",
    body: "Acuerdos de palabra, pagos sin respaldo y documentos dispersos vuelven difícil defender qué se pactó y qué ya se pagó.",
  },
];

export function ProblemSection() {
  return (
    <section
      id="problema"
      className="scroll-mt-20 border-y border-slate-100 bg-white px-4 py-20 sm:px-6 sm:py-28"
    >
      <div className="mx-auto max-w-6xl">
        <RevealOnScroll className="text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-red-600">
            El problema real
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Si manejas obra, seguramente esto te pasa cada semana
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-600">
            No es falta de esfuerzo. Es falta de un sistema donde viva toda la
            economía de tus proyectos.
          </p>
        </RevealOnScroll>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {ITEMS.map(({ icon: Icon, title, body }, index) => (
            <RevealOnScroll
              key={title}
              delay={index * 70}
              variant={index % 2 === 0 ? "fade-up" : "scale-in"}
            >
              <div className="group h-full rounded-2xl border border-slate-200/80 bg-slate-50/50 p-6 transition hover:-translate-y-1 hover:border-slate-300 hover:bg-white hover:shadow-lg hover:shadow-slate-900/[0.06]">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600 ring-1 ring-red-100 transition group-hover:scale-110 group-hover:bg-red-100">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {body}
                </p>
              </div>
            </RevealOnScroll>
          ))}
        </div>
      </div>
    </section>
  );
}
