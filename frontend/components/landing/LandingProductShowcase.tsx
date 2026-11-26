"use client";

import { BarChart3, FileCheck2, HardHat, PackageCheck, WalletCards } from "lucide-react";
import { RevealOnScroll } from "./RevealOnScroll";

const MODULES = [
  {
    icon: BarChart3,
    eyebrow: "Dinero de la obra",
    title: "Sabes si la obra va dejando utilidad antes de terminarla",
    body: "En planes con finanzas, presupuesto, gasto real y margen viven juntos. Ya no esperas al cierre para detectar desviaciones.",
    stat: "$284,500",
    statLabel: "utilidad estimada del mes",
    accent: "from-blue-600/15 to-indigo-500/5",
    rows: ["Presupuesto: $1.2M", "Real acumulado: $918K", "Margen estimado: 23%"],
  },
  {
    icon: WalletCards,
    eyebrow: "Nómina semanal",
    title: "Pagas con datos completos, no con capturas sueltas",
    body: "Asistencias, días trabajados y totales por trabajador quedan conectados a cada obra.",
    stat: "30 min",
    statLabel: "para preparar la nómina",
    accent: "from-emerald-500/15 to-teal-500/5",
    rows: ["45 trabajadores activos", "4 cuadrillas", "Pagos revisados"],
  },
  {
    icon: PackageCheck,
    eyebrow: "Materiales por obra",
    title: "Cada pedido queda asignado al proyecto correcto",
    body: "Registra materiales y evita que compras, notas y autorizaciones se pierdan entre chats.",
    stat: "42",
    statLabel: "pedidos registrados",
    accent: "from-amber-500/15 to-orange-500/5",
    rows: ["Cemento · Obra Lomas", "Acero · Torre Norte", "Pintura · Casa Club"],
  },
  {
    icon: FileCheck2,
    eyebrow: "Contratos y evidencias",
    title: "Formaliza acuerdos sin depender de memoria o WhatsApp",
    body: "Documentos, subcontratos y registros importantes quedan listos para consultar cuando hay una aclaración.",
    stat: "100%",
    statLabel: "trazabilidad por proyecto",
    accent: "from-slate-700/10 to-slate-500/5",
    rows: ["Subcontrato firmado", "Pago documentado", "Evidencia guardada"],
  },
];

export function LandingProductShowcase() {
  return (
    <section
      id="producto"
      className="scroll-mt-20 overflow-hidden bg-slate-950 px-4 py-20 text-white sm:px-6 sm:py-28"
    >
      <div className="mx-auto max-w-6xl">
        <RevealOnScroll className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-emerald-300">
            Tuvia por dentro
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
            Lo que pasa en campo conectado con el dinero de la obra
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-slate-300">
            Tuvia no intenta ser un ERP pesado. Ordena lo que más afecta el margen:
            personal, nómina, materiales, subcontratos, contratos y reportes según tu plan.
          </p>
        </RevealOnScroll>

        <div className="mt-14 grid gap-5 lg:grid-cols-2">
          {MODULES.map(({ icon: Icon, eyebrow, title, body, stat, statLabel, accent, rows }, index) => (
            <RevealOnScroll
              key={title}
              delay={(index % 2) * 120}
              variant={index % 2 === 0 ? "slide-right" : "slide-left"}
            >
              <article
                className={`group relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br ${accent} p-6 shadow-2xl shadow-black/20 transition hover:-translate-y-1 hover:border-white/20 hover:bg-white/[0.08] sm:p-8`}
              >
                <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-white/10 blur-3xl transition group-hover:bg-white/15" />
                <div className="relative flex flex-col gap-8 md:flex-row md:items-start">
                  <div className="flex-1">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-emerald-200 ring-1 ring-white/10">
                      <Icon className="h-6 w-6" />
                    </div>
                    <p className="mt-5 text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">
                      {eyebrow}
                    </p>
                    <h3 className="mt-2 text-2xl font-bold tracking-tight text-white">{title}</h3>
                    <p className="mt-3 text-sm leading-relaxed text-slate-300">{body}</p>
                  </div>

                  <div className="w-full rounded-2xl border border-white/10 bg-slate-950/50 p-4 shadow-inner md:max-w-[230px]">
                    <div className="flex items-center gap-2">
                      <HardHat className="h-4 w-4 text-emerald-300" />
                      <span className="text-xs font-semibold text-slate-300">Vista rápida</span>
                    </div>
                    <p className="mt-4 text-3xl font-bold tracking-tight text-white">{stat}</p>
                    <p className="text-xs text-slate-400">{statLabel}</p>
                    <div className="mt-5 space-y-2">
                      {rows.map((row, rowIndex) => (
                        <div
                          key={row}
                          className="rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-xs text-slate-200"
                          style={{ transitionDelay: `${rowIndex * 70}ms` }}
                        >
                          {row}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </article>
            </RevealOnScroll>
          ))}
        </div>
      </div>
    </section>
  );
}
