/** Valores admitidos por Playwright `page.setContent`. */
export type PdfContentWaitUntil =
  | "load"
  | "domcontentloaded"
  | "networkidle"
  | "commit";

/** Opciones para PDF desde HTML (recibos Letter, márgenes, etc.). */
export type GeneratePdfFromHtmlOptions = {
  format?: "A4" | "Letter";
  margin?: { top: string; right: string; bottom: string; left: string };
  preferCSSPageSize?: boolean;
  /** Por defecto `domcontentloaded` (HTML estático sin red). */
  waitUntil?: PdfContentWaitUntil;
};
