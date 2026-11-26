import type { Metadata } from "next";
import { SeoKeywordLanding } from "@/components/landing/SeoKeywordLanding";
import { SITE_URL } from "@/lib/siteMetadata";

export const metadata: Metadata = {
  title: "Software de control de obra para constructoras en México",
  description:
    "Controla obras, personal, asistencia, nómina, materiales y costos por proyecto con Tuvia. Software de control de obra para constructoras en México.",
  alternates: {
    canonical: `${SITE_URL}/software-control-obra`,
  },
};

export default function SoftwareControlObraPage() {
  return (
    <SeoKeywordLanding
      eyebrow="Software de control de obra"
      title="Control de obra para constructoras que ya no quieren depender de Excel"
      description="Tuvia centraliza proyectos, trabajadores, asistencia, nómina, materiales y costos para que cada obra tenga información clara y accionable."
      problemTitle="Cuando la obra crece, WhatsApp y Excel dejan huecos"
      problems={[
        "La información vive en chats, notas y archivos duplicados.",
        "No sabes qué trabajador, pedido o pago pertenece a cada proyecto.",
        "Los reportes llegan tarde y nadie confía por completo en los números.",
      ]}
      solutionTitle="Una plataforma operativa para ordenar la obra"
      solution="Registra proyectos, asigna trabajadores, captura asistencia, genera nómina por semana y conecta materiales/subcontratos al costo del proyecto."
      modules={[
        {
          title: "Proyectos y responsables",
          body: "Organiza obras activas con datos clave y responsable asignado.",
        },
        {
          title: "Personal y asistencia",
          body: "Asigna trabajadores a obra y registra asistencia semanal de lunes a sábado.",
        },
        {
          title: "Costos por proyecto",
          body: "Conecta nómina, materiales y subcontratos para consultar el costo real de cada obra.",
        },
      ]}
      finalCta="Ordena tus obras sin meter un ERP pesado"
    />
  );
}
