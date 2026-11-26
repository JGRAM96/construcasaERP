"use client";

import { ArrowDownRight, ArrowUpRight, CheckCircle2, HardHat, ReceiptText } from "lucide-react";

const chartBars = [42, 66, 48, 82, 58, 94, 72, 100, 78, 92, 86, 98];

const liveSignals = [
  { label: "Nómina revisada", value: "$186K", icon: CheckCircle2 },
  { label: "Materiales cargados", value: "42 pedidos", icon: ReceiptText },
  { label: "Obra activa", value: "Casa Lomas", icon: HardHat },
];

/**
 * Mock visual tipo dashboard financiero (obras / utilidad / tendencia)
 */
export function FinancialDashboardMock() {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/[0.08] ring-1 ring-slate-900/[0.04]">
      <div className="pointer-events-none absolute -right-24 top-12 h-48 w-48 rounded-full bg-tuvia-secondary/10 blur-3xl" />
      <div className="pointer-events-none absolute -left-24 bottom-8 h-48 w-48 rounded-full bg-tuvia-primary/10 blur-3xl" />

      <div className="relative flex items-center gap-2 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white px-4 py-3 sm:px-5">
        <div className="flex gap-1.5">
          <span className="h-3 w-3 rounded-full bg-red-400/80" />
          <span className="h-3 w-3 rounded-full bg-amber-400/80" />
          <span className="h-3 w-3 rounded-full bg-emerald-400/80" />
        </div>
        <span className="ml-2 text-xs font-medium text-slate-400">app.tuvia.mx · Finanzas</span>
        <span className="ml-auto hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-100 sm:inline-flex">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 motion-safe:animate-pulse-soft" />
          En vivo
        </span>
      </div>

      <div className="relative grid gap-0 lg:grid-cols-[220px_1fr]">
        <aside className="hidden border-r border-slate-100 bg-slate-50/80 p-4 lg:block">
          <div className="space-y-1 text-sm">
            {["Resumen", "Obras activas", "Nómina", "Materiales", "Subcontratos"].map(
              (item, i) => (
                <div
                  key={item}
                  className={`rounded-lg px-3 py-2.5 font-medium ${
                    i === 0
                      ? "bg-white text-tuvia-primary shadow-sm ring-1 ring-slate-200/80"
                      : "text-slate-500"
                  }`}
                >
                  {item}
                </div>
              )
            )}
          </div>
        </aside>

        <div className="p-4 sm:p-6 lg:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Utilidad estimada (mes)
              </p>
              <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                $284,500
                <span className="ml-2 text-lg font-semibold text-emerald-600">+12%</span>
              </p>
              <p className="mt-1 text-sm text-slate-500">vs. mes anterior · 4 obras</p>
            </div>
            <div className="flex gap-3">
              <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-center transition hover:-translate-y-0.5 hover:bg-white hover:shadow-sm">
                <p className="text-xs text-slate-500">Presupuesto</p>
                <p className="text-lg font-bold text-slate-800">$1.2M</p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-center transition hover:-translate-y-0.5 hover:bg-white hover:shadow-sm">
                <p className="text-xs text-slate-500">Real</p>
                <p className="text-lg font-bold text-slate-800">$918K</p>
              </div>
            </div>
          </div>

          <div className="relative mt-8 overflow-hidden rounded-xl border border-slate-100 bg-gradient-to-b from-slate-50/50 to-white p-4">
            <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-1/3 -skew-x-12 bg-white/50 blur-xl motion-safe:animate-shimmer sm:block" />
            <div className="mb-4 flex items-end justify-between gap-2">
              {chartBars.map((h, i) => (
                <div
                  key={i}
                  className="origin-bottom flex-1 rounded-t bg-gradient-to-t from-tuvia-primary/25 to-tuvia-primary/70 opacity-0 motion-safe:animate-bar-rise motion-reduce:opacity-100"
                  style={{
                    height: `${h}px`,
                    maxHeight: "100px",
                    animationDelay: `${i * 55}ms`,
                  }}
                />
              ))}
            </div>
            <div className="flex justify-between text-[10px] font-medium uppercase tracking-wide text-slate-400">
              <span>Ene</span>
              <span>Jun</span>
              <span>Dic</span>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              { label: "Nómina semanal", val: "$186K", trend: "ok", delta: "-3%" },
              { label: "Materiales", val: "$42K", trend: "warn", delta: "+8%" },
              { label: "Subcontratos", val: "$124K", trend: "ok", delta: "-1%" },
            ].map((row) => (
              <div
                key={row.label}
                className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
              >
                <p className="text-xs text-slate-500">{row.label}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="font-semibold text-slate-900">{row.val}</p>
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                      row.trend === "ok"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    {row.trend === "ok" ? (
                      <ArrowDownRight className="h-3 w-3" />
                    ) : (
                      <ArrowUpRight className="h-3 w-3" />
                    )}
                    {row.delta}
                  </span>
                </div>
                <span
                  className={`mt-1 inline-block text-[10px] font-medium ${
                    row.trend === "ok" ? "text-emerald-600" : "text-amber-600"
                  }`}
                >
                  {row.trend === "ok" ? "● En tiempo" : "● Revisar"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="relative grid border-t border-slate-100 bg-slate-50/70 sm:grid-cols-3">
        {liveSignals.map(({ label, value, icon: Icon }) => (
          <div key={label} className="flex items-center gap-3 border-slate-100 px-4 py-3 sm:border-r last:sm:border-r-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-tuvia-primary shadow-sm ring-1 ring-slate-200/70">
              <Icon className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
              <p className="text-sm font-semibold text-slate-900">{value}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
