"use client";

import Link from "next/link";
import { MessageCircle, TrendingUp, UsersRound, WalletCards } from "lucide-react";
import { FinancialDashboardMock } from "./FinancialDashboardMock";
import { buildWhatsAppUrl } from "./landingConstants";
import { RevealOnScroll } from "./RevealOnScroll";

const HERO_METRICS = [
  {
    icon: TrendingUp,
    label: "Utilidad visible",
    value: "cada semana",
  },
  {
    icon: WalletCards,
    label: "Nómina y materiales",
    value: "en un solo lugar",
  },
  {
    icon: UsersRound,
    label: "Implementación",
    value: "en 1 día",
  },
];

export function LandingHero() {
  return (
    <section className="relative overflow-hidden px-4 pb-20 pt-14 sm:px-6 sm:pb-28 sm:pt-20 lg:pt-24">
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,#f8fafc_0%,#ffffff_45%,#f1f5f9_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_100%_60%_at_50%_-10%,rgba(30,58,138,0.12),transparent_55%)]" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%2394a3b8' fill-opacity='0.12'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
        }}
      />

      <div className="relative mx-auto max-w-6xl">
        <RevealOnScroll className="mx-auto max-w-3xl text-center" variant="fade-up">
          <p className="inline-flex items-center rounded-full border border-slate-200/80 bg-white/80 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 shadow-sm">
            Software de construcción para México
          </p>

          <h1 className="mt-6 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.1] lg:text-6xl">
            El problema no es construir.{" "}
            <span className="bg-gradient-to-r from-tuvia-primary to-indigo-600 bg-clip-text text-transparent">
              Es no saber si estás ganando dinero.
            </span>
          </h1>

          <p className="mt-6 text-lg leading-relaxed text-slate-600 sm:text-xl lg:text-2xl lg:leading-snug">
            Controla asistencia, nómina, materiales y costos por obra en un solo lugar.
            Ve con datos reales dónde se está yendo el dinero, sin depender de Excel.
          </p>

          <div className="mt-10 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center sm:justify-center">
            <Link
              href="/demo-access"
              className="inline-flex items-center justify-center rounded-full bg-tuvia-primary px-8 py-4 text-base font-semibold text-white shadow-lg shadow-tuvia-primary/25 transition hover:bg-tuvia-primary/90 hover:shadow-xl"
            >
              Ver demo con datos de obra
            </Link>
            <a
              href={buildWhatsAppUrl("quickQuestion")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 sm:px-7"
            >
              <MessageCircle className="h-4 w-4 text-[#25D366]" />
              Hablar por WhatsApp
            </a>
            <Link
              href="#como-funciona"
              className="inline-flex items-center justify-center rounded-full border border-transparent px-6 py-3 text-sm font-semibold text-slate-600 transition hover:text-slate-900 sm:px-7"
            >
              Ver cómo funciona
            </Link>
          </div>

          <p className="mt-4 text-sm text-slate-500">
            Demo inmediata · Sin tarjeta · Hecho para constructoras en México · Facturación
            mensual o anual
          </p>
        </RevealOnScroll>

        <RevealOnScroll
          className="mx-auto mt-10 grid max-w-4xl gap-3 sm:grid-cols-3"
          delay={120}
          variant="scale-in"
        >
          {HERO_METRICS.map(({ icon: Icon, label, value }) => (
            <div
              key={label}
              className="group rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-3 text-left shadow-sm backdrop-blur transition hover:-translate-y-1 hover:border-slate-300 hover:bg-white hover:shadow-md"
            >
              <Icon className="h-5 w-5 text-tuvia-primary transition group-hover:scale-110" />
              <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
              <p className="text-sm font-bold text-slate-900">{value}</p>
            </div>
          ))}
        </RevealOnScroll>

        <RevealOnScroll className="relative mx-auto mt-16 max-w-5xl lg:mt-20" delay={180}>
          <div className="absolute -inset-4 rounded-3xl bg-gradient-to-tr from-tuvia-primary/10 via-transparent to-emerald-500/10 blur-2xl" />
          <div className="relative motion-safe:animate-float">
            <FinancialDashboardMock />
          </div>
        </RevealOnScroll>
      </div>
    </section>
  );
}
