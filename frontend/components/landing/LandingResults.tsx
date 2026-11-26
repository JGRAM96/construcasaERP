"use client";

import { CheckCircle2, MinusCircle, TrendingUp } from "lucide-react";

const RESULTS = [
  {
    icon: TrendingUp,
    title: "Saber la utilidad real",
    text: "De estimaciones y “ojímetro” a números que puedes defender frente a tu equipo y clientes.",
  },
  {
    icon: MinusCircle,
    title: "Reducir pérdidas invisibles",
    text: "Detecta fugas de costo antes de que la obra cierre — no cuando ya no hay margen.",
  },
  {
    icon: CheckCircle2,
    title: "Tomar decisiones a tiempo",
    text: "Ajusta compras, personal o alcance con información unificada, no con reuniones de alinear Excel.",
  },
];

export function LandingResults() {
  return (
    <section className="border-y border-slate-100 bg-slate-900 px-4 py-20 text-white sm:px-6 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-center text-3xl font-bold tracking-tight sm:text-4xl">
          Lo que tu empresa gana
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-lg text-slate-300">
          No prometemos transformación digital vacía: prometemos claridad económica en la obra.
        </p>
        <div className="mt-14 grid gap-8 md:grid-cols-3">
          {RESULTS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
              <Icon className="h-8 w-8 text-emerald-400" />
              <h3 className="mt-4 text-xl font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
