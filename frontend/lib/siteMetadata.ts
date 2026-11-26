/**
 * Metadatos del sitio y Open Graph.
 * Copy en español: UTF-8, con tildes y ñ (véase también `lib/copyStandards.ts`).
 */
/** URL canónica del sitio (Open Graph). Definir NEXT_PUBLIC_SITE_URL en producción. */
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://www.tuvia.com.mx";

export const SITE_TITLE =
  "Tuvia | Control de costos de obra para constructoras en México | Implementación en 1 día";

/** <=160 caracteres (meta description / Open Graph). */
export const SITE_DESCRIPTION =
  "Controla nómina, materiales y costos por obra en un solo lugar. Implementación en 1 día. Sin Excel, sin perder información. Software para constructoras en México.";

/** Imagen OG en /public (1200x630). Regenerar con `python scripts/generate-og-image.py`. */
export const SITE_IMAGE = "/og-image.png";
