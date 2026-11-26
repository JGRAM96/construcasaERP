"use client";

import Link from "next/link";
import { RevealOnScroll } from "./RevealOnScroll";

const STEPS = [
  {
    number: "01",
    title: "Nos escribes y platicamos tu operación",
    description:
      "Nos cuentas cuántas obras manejas, cuántos trabajadores tienes y qué necesitas resolver. Sin formularios, sin esperas.",
  },
  {
    number: "02",
    title: "Ves el sistema funcionando con tus datos",
    description:
      "Te mostramos una demo con ejemplos de tu operación real: tu nómina, tus materiales, tus obras. No es teoría, es tu información.",
  },
  {
    number: "03",
    title: "En 1 día tienes todo configurado",
    description:
      "Cargamos tus proyectos, trabajadores y catálogos. No te dejamos solo con un tutorial: te acompañamos hasta que tu equipo lo domine.",
  },
  {
    number: "04",
    title: "Sabes exactamente cuánto ganas por obra",
    description:
      "Nómina semanal, costos por obra, materiales registrados. En la primera semana ya tienes visibilidad real de tu operación.",
  },
];

export function HowItWorks() {
  return (
    <section
      id="como-funciona"
      className="scroll-mt-20 bg-gradient-to-b from-slate-50 to-white px-4 py-20 sm:px-6 sm:py-28"
    >
      <div className="mx-auto max-w-6xl">
        <RevealOnScroll className="text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-tuvia-primary">
            Así funciona
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            De no saber cuánto gastas a tener control real en 4 pasos
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-600">
            No necesitas ser experto en tecnología. Nosotros te llevamos de la
            mano.
          </p>
        </RevealOnScroll>

        <div className="relative mt-14">
          <div className="absolute left-8 top-0 hidden h-full w-px overflow-hidden bg-slate-200 lg:block">
            <div className="h-full w-full origin-top bg-gradient-to-b from-tuvia-primary via-tuvia-secondary to-transparent motion-safe:animate-bar-rise" />
          </div>

          <div className="grid gap-8 lg:gap-12">
            {STEPS.map(({ number, title, description }, index) => (
              <RevealOnScroll
                key={number}
                delay={index * 110}
                variant={index % 2 === 0 ? "slide-right" : "fade-up"}
              >
                <div className="relative flex gap-6 lg:gap-8">
                  <div className="relative z-10 flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-tuvia-primary text-xl font-bold text-white shadow-lg shadow-tuvia-primary/20 transition hover:scale-105">
                    {number}
                  </div>
                  <div className="rounded-2xl border border-transparent pt-2 transition hover:border-slate-200 hover:bg-white/70 hover:px-4 hover:pb-4 hover:shadow-sm">
                    <h3 className="text-xl font-semibold text-slate-900">
                      {title}
                    </h3>
                    <p className="mt-2 max-w-xl text-base leading-relaxed text-slate-600">
                      {description}
                    </p>
                  </div>
                </div>
              </RevealOnScroll>
            ))}
          </div>
        </div>

        <RevealOnScroll className="mt-14 flex justify-center" delay={120}>
          <Link
            href="/demo-access"
            className="inline-flex items-center justify-center rounded-full bg-tuvia-primary px-8 py-4 text-base font-semibold text-white shadow-lg shadow-tuvia-primary/25 transition hover:bg-tuvia-primary/90 hover:shadow-xl"
          >
            Ver demo con datos de obra
          </Link>
        </RevealOnScroll>
      </div>
    </section>
  );
}
