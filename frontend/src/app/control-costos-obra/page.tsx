import type { Metadata } from "next";
import { SeoKeywordLanding } from "@/components/landing/SeoKeywordLanding";
import { SITE_URL } from "@/lib/siteMetadata";

export const metadata: Metadata = {
  title: "Control de costos de obra por proyecto | Tuvia",
  description:
    "Controla costos de obra con nómina, materiales, subcontratos e ingresos por proyecto. Tuvia ayuda a constructoras mexicanas a ver margen y utilidad.",
  alternates: {
    canonical: `${SITE_URL}/control-costos-obra`,
  },
};

export default function ControlCostosObraPage() {
  return (
    <SeoKeywordLanding
      eyebrow="Control de costos de obra"
      title="Sabe cada semana si tus obras van ganando o perdiendo dinero"
      description="Tuvia une nómina, pedidos de materiales, subcontratos e ingresos para que el costo de obra deje de ser una sorpresa al cierre."
      problemTitle="El margen se pierde cuando los costos no están conectados"
      problems={[
        "Pagas nómina sin saber si ese gasto ya se comió el margen.",
        "Las compras de materiales quedan separadas del presupuesto de la obra.",
        "Subcontratos, pagos y estimaciones se revisan tarde o en archivos sueltos.",
      ]}
      solutionTitle="Costeo operativo basado en movimientos reales"
      solution="Tuvia registra movimientos de nómina, materiales, subcontratos e ingresos por estimación para mostrar costos y utilidad dentro del modelo financiero del sistema."
      modules={[
        {
          title: "Nómina como costo",
          body: "La nómina generada por semana entra al costo operativo del proyecto.",
        },
        {
          title: "Materiales con factura",
          body: "Los pedidos comprados y facturados alimentan el costo de materiales.",
        },
        {
          title: "Reportes financieros",
          body: "En planes con finanzas, revisa costos, margen y reportes por proyecto o globales.",
        },
      ]}
      finalCta="Deja de revisar la utilidad hasta el final de la obra"
    />
  );
}
