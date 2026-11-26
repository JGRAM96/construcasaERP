"use client";

import {
  Banknote,
  ClipboardList,
  FileSignature,
  LineChart,
  Package,
  Users,
} from "lucide-react";

const BLOCKS = [
  {
    icon: Users,
    title: "Control de nómina por obra",
    desc: "Semanas, trabajadores y montos conectados al proyecto. Ves el impacto en el momento.",
  },
  {
    icon: LineChart,
    title: "Costos reales en tiempo real",
    desc: "Presupuesto vs. ejecutado: materiales, mano de obra y otros gastos en un solo tablero.",
  },
  {
    icon: Banknote,
    title: "Subcontratos y pagos",
    desc: "Acuerdos, avances y comprobantes ordenados para que nada se te escape.",
  },
  {
    icon: FileSignature,
    title: "Generación automática de contratos",
    desc: "Contratos de obra y laborales alineados a tu operación — sin partir de cero cada vez.",
  },
  {
    icon: Package,
    title: "Materiales y pedidos",
    desc: "Seguimiento de compras ligado a la obra para cerrar el círculo de costos.",
  },
  {
    icon: ClipboardList,
    title: "Visibilidad sin ser contadores",
    desc: "Pensado para dueños y administración de obra — no para reemplazar a tu despacho contable.",
  },
];

export function LandingSolution() {
  return (
    <section
      id="solucion"
      className="scroll-mt-20 bg-gradient-to-b from-slate-50 to-white px-4 py-20 sm:px-6 sm:py-28"
    >
      <div className="mx-auto max-w-6xl">
        <p className="text-center text-sm font-semibold uppercase tracking-wider text-tuvia-primary">
          Tuvia
        </p>
        <h2 className="mt-3 text-center text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Operación de obra clara, sin parecer SAP
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-lg text-slate-600">
          Un sistema ligero para constructoras, arquitectos y pymes que necesitan saber si la obra
          deja utilidad — no otro software contable.
        </p>

        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {BLOCKS.map(({ icon: Icon, title, desc }) => (
            <article
              key={title}
              className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm transition hover:border-indigo-200 hover:shadow-md"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-tuvia-primary">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{desc}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
