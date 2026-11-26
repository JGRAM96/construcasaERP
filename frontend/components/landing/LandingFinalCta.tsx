"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ScheduleDemoButton } from "@/components/demo/ScheduleDemoModal";

export function LandingFinalCta() {
  return (
    <section className="px-4 pb-24 pt-4 sm:px-6 sm:pb-32">
      <div className="mx-auto max-w-4xl overflow-hidden rounded-3xl bg-gradient-to-br from-tuvia-primary via-indigo-700 to-indigo-900 px-6 py-16 text-center shadow-2xl shadow-indigo-900/30 sm:px-12 sm:py-20">
        <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
          Empieza gratis ahora
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-lg text-indigo-100">
          Deja de operar a ciegas. Centraliza asistencia, nómina, materiales y costos en un sistema
          hecho para obras en México — sin ser SAP y sin ser contabilidad.
        </p>
        <div className="mt-10 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center sm:justify-center">
          <Link
            href="/demo-access"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-10 py-4 text-base font-semibold text-tuvia-primary shadow-lg transition hover:bg-indigo-50"
          >
            Ver demo con datos de obra
            <ArrowRight className="h-5 w-5" />
          </Link>
          <Link
            href="/register"
            className="inline-flex items-center justify-center rounded-full border-2 border-white/90 bg-transparent px-10 py-4 text-base font-semibold text-white shadow-sm transition hover:bg-white/10"
          >
            Crear cuenta
          </Link>
        </div>
        <div className="mt-6 flex justify-center">
          <ScheduleDemoButton
            label="Prefiero agendar una llamada"
            className="border-0 bg-transparent p-1 text-sm font-medium text-indigo-200 underline decoration-indigo-200/60 underline-offset-4 transition hover:text-white"
          />
        </div>
        <p className="mt-4 text-sm text-indigo-200">
          14 días para evaluar con tu equipo · Sin compromiso
        </p>
      </div>
    </section>
  );
}
