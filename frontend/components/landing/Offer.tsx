"use client";

import Link from "next/link";
import { MessageCircle, Check } from "lucide-react";
import { buildWhatsAppUrl } from "./landingConstants";

const INCLUDES = [
  "Implementación completa en 1 día hábil con tus obras y trabajadores",
  "Acompañamiento personalizado las primeras 4 semanas",
  "Soporte directo por WhatsApp con nuestro equipo",
  "Demo con datos de ejemplo para que tu equipo lo entienda rápido",
  "Sin permanencia: si no te funciona, cancelas sin costo",
];

export function Offer() {
  return (
    <section className="px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto max-w-4xl">
        <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-tuvia-primary via-indigo-700 to-indigo-900 px-6 py-16 text-center shadow-2xl shadow-indigo-900/30 sm:px-12 sm:py-20">
          <p className="text-sm font-semibold uppercase tracking-wider text-indigo-200">
            Implementación guiada
          </p>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
            Te ayudamos a pasar de Excel a control de obra sin complicarte
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-indigo-100">
            No te damos acceso y te dejamos solo. Configuramos tu cuenta,
            cargamos tu información y te acompañamos hasta que tu equipo domine
            el sistema.
          </p>

          <ul className="mx-auto mt-10 max-w-lg space-y-4 text-left">
            {INCLUDES.map((item) => (
              <li key={item} className="flex gap-3 text-indigo-50">
                <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
                <span className="text-base">{item}</span>
              </li>
            ))}
          </ul>

          <div className="mt-10 flex flex-col items-center gap-3">
            <Link
              href="/demo-access"
              className="inline-flex items-center justify-center rounded-full bg-white px-10 py-4 text-base font-semibold text-tuvia-primary shadow-lg transition hover:bg-indigo-50"
            >
              Ver demo con datos de obra
            </Link>
            <a
              href={buildWhatsAppUrl("launchOffer")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/40 bg-transparent px-6 py-2.5 text-sm font-medium text-indigo-100 transition hover:bg-white/10"
            >
              <MessageCircle className="h-4 w-4" />
              Consultar oferta por WhatsApp
            </a>
            <p className="text-sm text-indigo-200">
              Respondemos en menos de 2 horas en día hábil
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
