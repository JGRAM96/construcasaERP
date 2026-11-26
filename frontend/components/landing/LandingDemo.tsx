"use client";

import { useState } from "react";
import Link from "next/link";
import { BarChart3, Boxes, FileCheck2, MessageCircle, WalletCards } from "lucide-react";
import { cn } from "@/lib/utils";
import { buildWhatsAppUrl } from "./landingConstants";
import { RevealOnScroll } from "./RevealOnScroll";

const MODULES = [
  {
    icon: BarChart3,
    title: "Dinero",
    heading: "Tu margen visible en cada obra",
    description: "Compara presupuesto contra gasto real y detecta desviaciones antes de que se vuelvan pérdida.",
    metric: "$284,500",
    label: "utilidad estimada",
    rows: ["Casa Lomas · 23% margen", "Torre Norte · revisar materiales", "Casa Club · avance correcto"],
    accent: "from-indigo-500 to-blue-600",
  },
  {
    icon: WalletCards,
    title: "Nómina",
    heading: "La semana de trabajo lista para pagar",
    description: "Días, asistencias y totales por trabajador quedan organizados sin perseguir capturas.",
    metric: "45",
    label: "trabajadores activos",
    rows: ["Cuadrilla Norte · $42,800", "Acabados · $31,400", "Instalaciones · $28,600"],
    accent: "from-emerald-500 to-teal-600",
  },
  {
    icon: Boxes,
    title: "Materiales",
    heading: "Pedidos ligados al proyecto correcto",
    description: "Cada compra se registra con obra, proveedor y costo para que el gasto no se pierda.",
    metric: "42",
    label: "pedidos del mes",
    rows: ["Cemento · autorizado", "Acero · pendiente de factura", "Pintura · entregado"],
    accent: "from-amber-500 to-orange-600",
  },
  {
    icon: FileCheck2,
    title: "Contratos",
    heading: "Acuerdos y evidencias en orden",
    description: "Subcontratos, pagos y documentos importantes quedan disponibles para cualquier aclaración.",
    metric: "12",
    label: "documentos activos",
    rows: ["Subcontrato firmado", "Pago documentado", "Evidencia de entrega"],
    accent: "from-slate-700 to-slate-900",
  },
];

export function LandingDemo() {
  const [activeModule, setActiveModule] = useState(MODULES[0]);

  return (
    <section id="demo" className="scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <RevealOnScroll className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-tuvia-primary">
            Demo interactiva
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Todo lo que necesitas ver, en un solo lugar
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-600">
            Prueba la demo con asistencias, nómina y costos ya cargados, o revisa aquí cómo se
            conecta el trabajo de campo con el dinero de la obra.
          </p>
        </RevealOnScroll>

        <RevealOnScroll className="mt-14 grid gap-6 lg:grid-cols-[0.9fr_1.25fr]" delay={100}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {MODULES.map((module) => {
              const Icon = module.icon;
              const isActive = activeModule.title === module.title;

              return (
                <button
                  key={module.title}
                  type="button"
                  onClick={() => setActiveModule(module)}
                  className={cn(
                    "group rounded-2xl border p-5 text-left transition hover:-translate-y-0.5 hover:shadow-md",
                    isActive
                      ? "border-tuvia-primary bg-tuvia-primary text-white shadow-lg shadow-tuvia-primary/15"
                      : "border-slate-200 bg-white text-slate-900 hover:border-slate-300"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "flex h-11 w-11 items-center justify-center rounded-xl ring-1 transition",
                        isActive
                          ? "bg-white/15 text-white ring-white/20"
                          : "bg-slate-50 text-tuvia-primary ring-slate-200 group-hover:bg-white"
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="font-semibold">{module.title}</p>
                      <p className={cn("text-sm", isActive ? "text-blue-100" : "text-slate-500")}>
                        {module.label}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl shadow-slate-900/[0.07] sm:p-8">
            <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${activeModule.accent}`} />
            <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-tuvia-primary/10 blur-3xl" />
            <div className="relative grid gap-8 lg:grid-cols-[1fr_260px]">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wider text-tuvia-primary">
                  {activeModule.title}
                </p>
                <h3 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
                  {activeModule.heading}
                </h3>
                <p className="mt-3 text-base leading-relaxed text-slate-600">
                  {activeModule.description}
                </p>

                <div className="mt-8 rounded-2xl border border-slate-100 bg-slate-50 p-4">
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Movimiento de la obra
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                      Actualizado
                    </span>
                  </div>
                  <div className="space-y-3">
                    {activeModule.rows.map((row, index) => (
                      <div
                        key={row}
                        className="flex items-center justify-between rounded-xl bg-white px-4 py-3 shadow-sm ring-1 ring-slate-100"
                      >
                        <span className="text-sm font-medium text-slate-700">{row}</span>
                        <span
                          className="h-2 rounded-full bg-gradient-to-r from-tuvia-primary/50 to-tuvia-secondary"
                          style={{ width: `${46 + index * 18}px` }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-gradient-to-b from-slate-50 to-white p-5 shadow-inner">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Indicador clave
                </p>
                <p className="mt-3 text-4xl font-bold tracking-tight text-slate-900">
                  {activeModule.metric}
                </p>
                <p className="mt-1 text-sm text-slate-500">{activeModule.label}</p>
                <div className="mt-6 space-y-2">
                  {[72, 54, 88, 64].map((width, index) => (
                    <div key={index} className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${activeModule.accent} transition-all duration-500`}
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </RevealOnScroll>

        <div className="mt-12 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/demo-access"
            className="inline-flex items-center justify-center rounded-full bg-tuvia-primary px-8 py-3.5 text-sm font-semibold text-white shadow-md transition hover:bg-tuvia-primary/90 sm:text-base"
          >
            Ver demo con datos de obra
          </Link>
          <a
            href={buildWhatsAppUrl("demo")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <MessageCircle className="h-4 w-4 text-[#25D366]" />
            Hablar por WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
}
