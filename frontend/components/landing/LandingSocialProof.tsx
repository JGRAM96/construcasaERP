"use client";

import { Building2, Quote } from "lucide-react";

const TESTIMONIALS = [
  {
    quote:
      "Por fin vimos en una sola pantalla si la obra iba arriba o abajo del presupuesto. Antes peleábamos con tres Excels distintos.",
    role: "Director de obra · Constructora",
    city: "Monterrey, MX",
  },
  {
    quote:
      "No somos contadores: necesitábamos control operativo. Tuvia nos dio números por proyecto sin complicarnos la vida.",
    role: "Administración · Arquitectura + obra",
    city: "CDMX",
  },
  {
    quote:
      "La nómina semanal conectada a la obra nos cambió cómo cobramos al cliente y cómo negociamos subcontratos.",
    role: "Dueño · PYME de construcción",
    city: "GDL",
  },
];

export function LandingSocialProof() {
  return (
    <section className="px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-500">
            <Building2 className="h-4 w-4" />
            Empresas constructoras ya lo usan
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Historias de equipos como el tuyo
          </h2>
          <p className="max-w-2xl text-slate-600">
            Testimonios iniciales de clientes en México — sustituye cuando tengas casos con logo y
            métricas reales.
          </p>
        </div>

        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <blockquote
              key={t.role}
              className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm"
            >
              <Quote className="h-8 w-8 text-indigo-200" />
              <p className="mt-4 flex-1 text-sm leading-relaxed text-slate-700">“{t.quote}”</p>
              <footer className="mt-6 border-t border-slate-100 pt-4">
                <p className="text-sm font-semibold text-slate-900">{t.role}</p>
                <p className="text-xs text-slate-500">{t.city}</p>
              </footer>
            </blockquote>
          ))}
        </div>
      </div>
    </section>
  );
}
