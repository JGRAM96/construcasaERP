/**
 * Une varios PDF en buffer en un solo documento (sin cambiar la API de respuesta).
 */
import { PDFDocument } from "pdf-lib";

/** Une dos PDF; el resultado sustituye a los anteriores en el flujo incremental. */
export async function mergeTwoPdfBuffers(a: Buffer, b: Buffer): Promise<Buffer> {
  const mergedPdf = await PDFDocument.create();
  const docA = await PDFDocument.load(a);
  const pagesA = await mergedPdf.copyPages(docA, docA.getPageIndices());
  pagesA.forEach((p) => mergedPdf.addPage(p));
  const docB = await PDFDocument.load(b);
  const pagesB = await mergedPdf.copyPages(docB, docB.getPageIndices());
  pagesB.forEach((p) => mergedPdf.addPage(p));
  return Buffer.from(await mergedPdf.save());
}

export async function mergePdfBuffers(buffers: Buffer[]): Promise<Buffer> {
  if (buffers.length === 0) {
    throw new Error("mergePdfBuffers: ningún buffer");
  }
  if (buffers.length === 1) {
    return buffers[0]!;
  }
  let acc = buffers[0]!;
  for (let i = 1; i < buffers.length; i++) {
    acc = await mergeTwoPdfBuffers(acc, buffers[i]!);
  }
  return acc;
}
