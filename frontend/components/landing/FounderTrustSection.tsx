"use client";

import Link from "next/link";
import { ExternalLink, MessageCircle } from "lucide-react";
import { buildWhatsAppUrl } from "./landingConstants";
import { RevealOnScroll } from "./RevealOnScroll";

const CREDENTIALS = [
  "Arquitecto con experiencia como residente y gestor de obra.",
  "Formación en valuación inmobiliaria, industrial y de negocios en marcha.",
  "Experiencia en proyectos privados, comerciales, educativos y gubernamentales.",
  "Capacitación en costos de construcción, OPUS, planeación y control de proyectos.",
];

export function FounderTrustSection() {
  return (
    <section className="border-y border-slate-100 bg-white px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
        <RevealOnScroll variant="slide-right">
          <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-50 p-8">
            <div className="flex aspect-square items-center justify-center rounded-3xl border border-slate-200 bg-white text-slate-500">
              <div className="text-center">
                <img
                  src="/founder-gustavo-ramirez.jpg"
                  alt="Gustavo Ramírez, fundador de Tuvia"
                  className="mx-auto h-40 w-40 rounded-full object-cover object-center ring-4 ring-white shadow-lg shadow-slate-900/10"
                />
                <p className="mt-5 text-xl font-bold text-slate-900">
                  Gustavo Ramírez
                </p>
                <p className="mt-2 text-sm font-medium leading-relaxed text-slate-600">
                  Fundador de Tuvia · Arquitecto especializado en control de obra,
                  costos y valuación
                </p>
              </div>
            </div>
          </div>
        </RevealOnScroll>

        <RevealOnScroll delay={120} variant="slide-left">
          <p className="text-sm font-semibold uppercase tracking-wider text-tuvia-primary">
            Una cara detrás de Tuvia
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Hecho por alguien que entiende que en obra no hay tiempo para software complicado
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-slate-600">
            Soy <span className="font-semibold text-slate-900">Gustavo Ramírez</span>,
            arquitecto por la Universidad De La Salle Bajío y fundador de Tuvia. He trabajado
            directamente en obra como residente, diseñador arquitectónico y gestor, participando
            en proyectos privados, comerciales, educativos y gubernamentales.
          </p>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Construí Tuvia porque viví el mismo caos que enfrentan muchas constructoras:
            obras controladas en Excel, errores en nómina, compras difíciles de rastrear,
            trámites, estimaciones y poca claridad sobre si una obra realmente deja utilidad.
          </p>
          <div className="mt-6 grid gap-3">
            {CREDENTIALS.map((credential) => (
              <div
                key={credential}
                className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700"
              >
                {credential}
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/demo-access"
              className="inline-flex items-center justify-center rounded-full bg-tuvia-primary px-7 py-3 text-sm font-semibold text-white transition hover:bg-tuvia-primary/90"
            >
              Ver demo con datos de obra
            </Link>
            <a
              href={buildWhatsAppUrl("quickQuestion")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <MessageCircle className="h-4 w-4 text-[#25D366]" />
              Hablar directo
            </a>
            <a
              href="https://www.linkedin.com/in/gustavo-ram%C3%ADrez-651572200/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-transparent px-5 py-3 text-sm font-semibold text-slate-500 transition hover:text-slate-900"
            >
              Ver LinkedIn
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}
