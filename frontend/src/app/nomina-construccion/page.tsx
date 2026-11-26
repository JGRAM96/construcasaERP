import type { Metadata } from "next";
import { SeoKeywordLanding } from "@/components/landing/SeoKeywordLanding";
import { SITE_URL } from "@/lib/siteMetadata";

export const metadata: Metadata = {
  title: "Nómina para construcción por obra y semana | Tuvia",
  description:
    "Registra asistencia y genera nómina semanal por obra con Tuvia. Control de personal y costos para constructoras en México.",
  alternates: {
    canonical: `${SITE_URL}/nomina-construccion`,
  },
};

export default function NominaConstruccionPage() {
  return (
    <SeoKeywordLanding
      eyebrow="Nómina para construcción"
      title="Nómina semanal por obra, conectada con asistencia y costos"
      description="Tuvia ayuda a constructoras a registrar asistencia de lunes a sábado, generar nómina por proyecto y reflejar ese gasto dentro del costo de obra."
      problemTitle="La nómina de obra se vuelve lenta cuando depende de capturas y WhatsApp"
      problems={[
        "Los días trabajados se confirman tarde o con información incompleta.",
        "El total semanal se calcula a mano y puede no coincidir con asistencia.",
        "Después es difícil saber cuánto costó realmente la mano de obra por proyecto.",
      ]}
      solutionTitle="Asistencia y nómina conectadas en una misma operación"
      solution="Registra asistencia semanal, genera nómina por obra y edita renglones cuando sea necesario. La regla de 6 días asistidos igual a 7 pagados está contemplada en el cálculo."
      modules={[
        {
          title: "Asistencia lunes a sábado",
          body: "Captura asistencia semanal para trabajadores asignados al proyecto.",
        },
        {
          title: "Cálculo por semana",
          body: "Genera nómina desde asistencia y salario semanal registrado.",
        },
        {
          title: "Recibos PDF",
          body: "Genera recibos de nómina cuando el flujo y el plan lo permiten.",
        },
      ]}
      finalCta="Reduce el tiempo de nómina sin perder trazabilidad"
    />
  );
}
