/**
 * Generación de PDF con Playwright (navegador compartido + límite de concurrencia).
 */

import fs from "fs";
import path from "path";
import { randomUUID } from "node:crypto";
import pLimit from "p-limit";
import { devVerbose, logAppError } from "../../../core/logging/logger";
import type { GeneratePdfFromHtmlOptions } from "./pdf.types";
import { contractTextToHtml } from "./pdfHtml";
import { TEMPLATES_DIR } from "./pdf.constants";
import { getBrowser } from "./pdfBrowser";

const PDF_MAX_CONCURRENCY = Math.max(
  1,
  Number.parseInt(process.env.PDF_MAX_CONCURRENCY ?? "2", 10) || 2
);

const pdfLimit = pLimit(PDF_MAX_CONCURRENCY);

const PDF_TIMEOUT_MS = 60_000;

async function generatePdfFromHtmlInternal(
  html: string,
  options: GeneratePdfFromHtmlOptions | undefined,
  meta: { kind: string }
): Promise<Buffer> {
  const jobId = randomUUID();
  const start = Date.now();
  const { kind } = meta;
  devVerbose("[PDF] start", { jobId, kind });

  try {
    const browser = await getBrowser();
    const page = await browser.newPage();
    page.setDefaultTimeout(PDF_TIMEOUT_MS);

    try {
      const waitUntil =
        options?.waitUntil ?? "domcontentloaded";
      await page.setContent(html, {
        waitUntil,
        timeout: PDF_TIMEOUT_MS,
      });

      const pdf = await page.pdf({
        format: options?.format ?? "A4",
        margin:
          options?.margin ?? {
            top: "1.5cm",
            right: "1.5cm",
            bottom: "1.5cm",
            left: "1.5cm",
          },
        printBackground: true,
        preferCSSPageSize: options?.preferCSSPageSize,
      });

      return Buffer.isBuffer(pdf) ? pdf : Buffer.from(pdf);
    } finally {
      await page.close().catch(() => {});
    }
  } catch (err) {
    logAppError("pdf.generatePdfFromHtml", err, {
      jobId,
      kind,
      durationMs: Date.now() - start,
    });
    throw err;
  } finally {
    devVerbose("[PDF] end", {
      jobId,
      kind,
      durationMs: Date.now() - start,
    });
  }
}

/**
 * Contrato desde texto markdown → plantilla `contractTemplate.html` → PDF.
 */
export async function generateContractPDF(contractText: string): Promise<Buffer> {
  const templatePath = path.join(TEMPLATES_DIR, "contractTemplate.html");
  let htmlTemplate = fs.readFileSync(templatePath, "utf-8");

  const bodyHtml = contractTextToHtml(contractText);
  htmlTemplate = htmlTemplate.replace("{{CONTRACT_CONTENT}}", bodyHtml);

  devVerbose("[PDF] contract template loaded (Playwright shared browser)");
  return pdfLimit(() =>
    generatePdfFromHtmlInternal(
      htmlTemplate,
      {
        format: "A4",
        margin: {
          top: "1.5cm",
          right: "1.5cm",
          bottom: "1.5cm",
          left: "1.5cm",
        },
      },
      { kind: "contract" }
    )
  );
}

/** Mismo motor que `generateContractPDF` (ensamblado estándar). */
export async function generateFromHtml(contractText: string): Promise<Buffer> {
  return generateContractPDF(contractText);
}

/** HTML completo → PDF (cola + singleton). */
export async function generatePdfFromHtml(
  html: string,
  options?: GeneratePdfFromHtmlOptions
): Promise<Buffer> {
  return pdfLimit(() =>
    generatePdfFromHtmlInternal(html, options, { kind: "html" })
  );
}

export const pdfPlaywrightService = {
  generateContractPDF,
  generateFromHtml,
  generatePdfFromHtml,
};
