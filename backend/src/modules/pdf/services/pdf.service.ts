/**
 * PDF — fachada pública (Playwright únicamente).
 * Implementación: pdfPlaywright.service.ts + pdfBrowser singleton.
 */

import fs from "fs";
import path from "path";
import {
  generateContractPDF,
  generateFromHtml,
  generatePdfFromHtml,
} from "./pdfPlaywright.service";

export type { GeneratePdfFromHtmlOptions } from "./pdf.types";

import { contractTextToHtml } from "./pdfHtml";
import { TEMPLATES_DIR } from "./pdf.constants";

export { generateContractPDF, generateFromHtml, generatePdfFromHtml };

/**
 * Varios contratos en un solo PDF (una página por contrato).
 * @param contractTexts - Markdown o HTML si `rawHtml: true`
 */
export async function generateBulkContractsFromTexts(
  contractTexts: string[],
  options?: { rawHtml?: boolean }
): Promise<Buffer> {
  if (contractTexts.length === 0) {
    throw new Error("No contract texts provided");
  }
  const templatePath = path.join(TEMPLATES_DIR, "contractTemplate.html");
  const htmlTemplate = fs.readFileSync(templatePath, "utf-8");
  const bodyParts = options?.rawHtml
    ? contractTexts
    : contractTexts.map((t) => contractTextToHtml(t));
  const combinedContent = bodyParts.join(
    '\n<div class="page-break"></div>\n'
  );
  const fullHtml = htmlTemplate.replace("{{CONTRACT_CONTENT}}", combinedContent);
  return generatePdfFromHtml(fullHtml);
}

/**
 * Un contrato laboral = un PDF (sin fusionar varios en un solo archivo).
 */
export async function generateSingleLaborContractPdf(
  contractText: string,
  options?: { rawHtml?: boolean }
): Promise<Buffer> {
  if (!contractText?.trim()) {
    throw new Error("No contract text provided");
  }
  const templatePath = path.join(TEMPLATES_DIR, "contractTemplate.html");
  const htmlTemplate = fs.readFileSync(templatePath, "utf-8");
  const bodyHtml = options?.rawHtml
    ? contractText
    : contractTextToHtml(contractText);
  const fullHtml = htmlTemplate.replace("{{CONTRACT_CONTENT}}", bodyHtml);
  return generatePdfFromHtml(fullHtml);
}

export const pdfService = {
  generateContractPDF,
  generateFromHtml,
  generatePdfFromHtml,
  generateBulkContractsFromTexts,
  generateSingleLaborContractPdf,
};
