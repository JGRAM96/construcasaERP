"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Minus, MessageCircle } from "lucide-react";
import {
  PUBLIC_PLAN_PRICE_LINES,
  type PublicPlanPriceKey,
} from "@/lib/publicPlanPricing";
import { buildWhatsAppUrl } from "./landingConstants";

/** Metadatos de planes — precios en `@/lib/publicPlanPricing` (coherente con onboarding Stripe). */
const PLANS: Array<{
  id: PublicPlanPriceKey;
  name: string;
  blurb: string;
  featured: boolean;
  badge?: string;
  features: string[];
}> = [
  {
    id: "arranque",
    name: "Arranque",
    blurb: "Ordena obras, nómina, materiales y subcontratos sin perder el control.",
    featured: false,
    features: [
      "Hasta 2 obras activas",
      "Hasta 20 trabajadores",
      "2 usuarios en equipo",
      "Nómina por obra",
      "Materiales y subcontratos",
      "Sin reportes financieros avanzados ni contratos generados",
    ],
  },
  {
    id: "crecimiento",
    name: "Crecimiento",
    blurb: "Para constructoras que ya necesitan reportes, contratos y finanzas claras.",
    featured: true,
    badge: "Más popular",
    features: [
      "Hasta 3 obras y 70 trabajadores",
      "4 usuarios · contratos y alertas",
      "Reportes financieros y generación de contratos",
      "Todo lo de Arranque y más",
    ],
  },
  {
    id: "empresa",
    name: "Empresa",
    blurb: "Escala operaciones con límites amplios y visibilidad total.",
    featured: false,
    features: [
      "Hasta 10 obras y 200 trabajadores",
      "10 usuarios · soporte priorizado",
      "Contratos, finanzas, reportes y alertas completas",
      "Pensado para operaciones mayores",
    ],
  },
];

type Cell = "yes" | "no" | "text";
const COMPARISON_ROWS: {
  label: string;
  arranque: { type: Cell; value?: string };
  crecimiento: { type: Cell; value?: string };
  empresa: { type: Cell; value?: string };
}[] = [
  {
    label: "Obras activas",
    arranque: { type: "text", value: "2" },
    crecimiento: { type: "text", value: "3" },
    empresa: { type: "text", value: "10" },
  },
  {
    label: "Trabajadores",
    arranque: { type: "text", value: "20" },
    crecimiento: { type: "text", value: "70" },
    empresa: { type: "text", value: "200" },
  },
  {
    label: "Usuarios",
    arranque: { type: "text", value: "2" },
    crecimiento: { type: "text", value: "4" },
    empresa: { type: "text", value: "10" },
  },
  {
    label: "Nómina",
    arranque: { type: "yes" },
    crecimiento: { type: "yes" },
    empresa: { type: "yes" },
  },
  {
    label: "Contratos",
    arranque: { type: "no" },
    crecimiento: { type: "yes" },
    empresa: { type: "yes" },
  },
  {
    label: "Reportes financieros",
    arranque: { type: "no" },
    crecimiento: { type: "yes" },
    empresa: { type: "yes" },
  },
  {
    label: "Materiales + subcontratos",
    arranque: { type: "yes" },
    crecimiento: { type: "yes" },
    empresa: { type: "yes" },
  },
  {
    label: "Soporte",
    arranque: { type: "text", value: "Estándar" },
    crecimiento: { type: "text", value: "Prioritario" },
    empresa: { type: "text", value: "Prioritario +" },
  },
];

function CellIcon({ cell }: { cell: { type: Cell; value?: string } }) {
  if (cell.type === "yes") {
    return (
      <span className="inline-flex justify-center text-emerald-600" aria-label="Incluido">
        <Check className="h-5 w-5" strokeWidth={2.5} />
      </span>
    );
  }
  if (cell.type === "no") {
    return (
      <span className="inline-flex justify-center text-slate-300" aria-label="No incluido">
        <Minus className="h-5 w-5" />
      </span>
    );
  }
  return (
    <span className="text-sm font-medium text-slate-800 tabular-nums">{cell.value}</span>
  );
}

function PlanCtAs({ featured }: { featured: boolean }) {
  return (
    <div className="mt-8 flex w-full flex-col gap-2.5">
      <Link
        href="/demo-access"
        className={`inline-flex w-full items-center justify-center rounded-full py-3.5 text-center text-sm font-semibold text-white transition ${
          featured
            ? "bg-tuvia-primary shadow-md shadow-tuvia-primary/20 hover:bg-tuvia-primary/90"
            : "bg-tuvia-primary hover:bg-tuvia-primary/90"
        }`}
      >
        Probar gratis
      </Link>
      <a
        href={buildWhatsAppUrl("pricing")}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-slate-200 bg-white py-2.5 text-center text-xs font-medium text-slate-700 transition hover:bg-slate-50 sm:text-sm"
      >
        <MessageCircle className="h-3.5 w-3.5 text-[#25D366]" />
        Hablar por WhatsApp
      </a>
    </div>
  );
}

export function LandingPricing() {
  const [billingCycle, setBillingCycle] = useState<"month" | "year">("month");

  return (
    <section id="precios" className="scroll-mt-20 bg-slate-50 px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <p className="text-center text-sm font-semibold uppercase tracking-wide text-tuvia-primary">
          Si hoy pierdes horas en nómina, compras y reportes, Tuvia te ayuda a recuperar control desde la primera semana
        </p>
        <h2 className="mt-3 text-center text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Precios claros, sin sorpresas
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-lg text-slate-600">
          Tres planes según el tamaño de tu operación. Facturación mensual o anual (anual = ahorro equivalente a 2 meses). Todos incluyen implementación en 1 día y acompañamiento.
        </p>

        <div className="mt-10 flex justify-center">
          <div
            className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm"
            role="group"
            aria-label="Ciclo de facturación"
          >
            <button
              type="button"
              onClick={() => setBillingCycle("month")}
              className={[
                "rounded-md px-4 py-2 text-sm font-medium transition",
                billingCycle === "month"
                  ? "bg-tuvia-primary text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
              ].join(" ")}
            >
              Mensual
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("year")}
              className={[
                "rounded-md px-4 py-2 text-sm font-medium transition",
                billingCycle === "year"
                  ? "bg-tuvia-primary text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
              ].join(" ")}
            >
              Anual (ahorro 2 meses)
            </button>
          </div>
        </div>

        <div className="mt-14 grid gap-8 lg:grid-cols-3 lg:items-stretch lg:gap-6">
          {PLANS.map((plan) => {
            const lines = PUBLIC_PLAN_PRICE_LINES[plan.id];
            const priceLine =
              billingCycle === "month" ? lines.priceLineMonthly : lines.priceLineYearly;
            return (
              <div
                key={plan.id}
                className={`relative flex flex-col rounded-2xl border bg-white p-8 shadow-sm transition ${
                  plan.featured
                    ? "z-10 scale-[1.05] border-2 border-tuvia-primary shadow-xl shadow-indigo-900/10 lg:py-10"
                    : "border-slate-200/80 hover:border-slate-300"
                }`}
              >
                {plan.badge ? (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-tuvia-primary px-4 py-1 text-xs font-bold uppercase tracking-wide text-white shadow-md">
                    {plan.badge}
                  </span>
                ) : null}
                <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                <p className="mt-2 min-h-[3rem] text-sm text-slate-600">{plan.blurb}</p>
                <p className="mt-6 min-h-[4.5rem] text-xl font-bold leading-snug tracking-tight text-slate-900 sm:text-2xl">
                  {priceLine}
                </p>
                <ul className="mt-8 flex-1 space-y-3">
                  {plan.features.map((f) => (
                    <li key={f} className="flex gap-2 text-sm text-slate-600">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      {f}
                    </li>
                  ))}
                </ul>
                <PlanCtAs featured={plan.featured} />
              </div>
            );
          })}
        </div>

        <div className="mt-16 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
          <h3 className="text-center text-lg font-bold text-slate-900 sm:text-xl">
            Comparativa de funciones
          </h3>
          <p className="mx-auto mt-2 max-w-2xl text-center text-sm text-slate-600">
            Finanzas, contratos y alertas se desbloquean según el plan contratado.
          </p>
          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="py-3 pr-4 font-semibold text-slate-700">Función</th>
                  <th className="px-2 py-3 text-center font-semibold text-slate-800">Arranque</th>
                  <th className="px-2 py-3 text-center font-semibold text-tuvia-primary">
                    Crecimiento
                  </th>
                  <th className="px-2 py-3 text-center font-semibold text-slate-800">Empresa</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.label}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50/80"
                  >
                    <td className="py-3.5 pr-4 font-medium text-slate-700">{row.label}</td>
                    <td className="px-2 py-3.5 text-center">
                      <CellIcon cell={row.arranque} />
                    </td>
                    <td className="bg-tuvia-primary/[0.04] px-2 py-3.5 text-center">
                      <CellIcon cell={row.crecimiento} />
                    </td>
                    <td className="px-2 py-3.5 text-center">
                      <CellIcon cell={row.empresa} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center gap-3 text-center">
          <Link
            href="/demo-access"
            className="inline-flex items-center justify-center rounded-full bg-tuvia-primary px-8 py-4 text-base font-semibold text-white shadow-lg shadow-tuvia-primary/25 transition hover:bg-tuvia-primary/90 hover:shadow-xl"
          >
            Probar gratis
          </Link>
          <a
            href={buildWhatsAppUrl("pricing")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <MessageCircle className="h-4 w-4 text-[#25D366]" />
            Hablar por WhatsApp sobre plan
          </a>
          <p className="max-w-xl text-sm text-slate-500">
            Te ayudamos a elegir el plan adecuado para tu operación. Cifras en MXN + IVA según
            aplique. El ciclo mensual o anual lo confirmas al pagar en Stripe tras crear tu cuenta.
          </p>
        </div>
      </div>
    </section>
  );
}
