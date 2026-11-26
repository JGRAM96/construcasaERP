import { LandingHome } from "@/components/landing/LandingHome";
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "@/lib/siteMetadata";

const homeJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Tuvia",
      url: SITE_URL,
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Tuvia",
      url: SITE_URL,
      inLanguage: "es-MX",
      publisher: {
        "@id": `${SITE_URL}/#organization`,
      },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#software`,
      name: "Tuvia",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "MXN",
        lowPrice: "799",
        highPrice: "3500",
      },
      audience: {
        "@type": "Audience",
        audienceType: "Constructoras y pymes de construcción en México",
      },
    },
    {
      "@type": "FAQPage",
      "@id": `${SITE_URL}/#faq`,
      mainEntity: [
        {
          "@type": "Question",
          name: "¿Es un ERP o un sistema contable?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "No. Tuvia es control operativo de obra: nómina, materiales y costos por proyecto.",
          },
        },
        {
          "@type": "Question",
          name: "¿Se puede usar desde el celular?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Sí. Funciona desde el navegador de cualquier celular, sin descargar una app.",
          },
        },
        {
          "@type": "Question",
          name: "¿Sirve para generar contratos laborales y de obra?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Sí. Tuvia genera contratos desde plantillas y permite resguardar documentos firmados según el plan.",
          },
        },
      ],
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeJsonLd) }}
      />
      <LandingHome />
    </>
  );
}
