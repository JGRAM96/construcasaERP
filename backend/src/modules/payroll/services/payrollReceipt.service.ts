/**
 * Payroll Receipt Service
 * Generates PDF receipts from HTML template.
 * PDF combinado se entrega en la misma petición; los recibos individuales se persisten
 * en background (cola in-memory) para no bloquear la respuesta.
 */

import path from 'path';
import fs from 'fs';
import { randomUUID } from 'node:crypto';
import { prisma } from '../../../core/db/prisma';
import { Decimal } from '@prisma/client/runtime/library';
import {
  pdfService,
  type GeneratePdfFromHtmlOptions,
} from '../../pdf/services/pdf.service';
import { mergeTwoPdfBuffers } from '../../pdf/services/pdfMerge';
import { supabase } from '../../../core/supabase/client';
import { logAppError, logAppInfo, logAppWarn } from '../../../core/logging/logger';
import { payrollQueue } from '../../../core/jobs/inMemoryJobQueue';

const TEMPLATES_DIR =
  process.env.TEMPLATES_DIR ?? path.join(process.cwd(), 'templates');

/** Mismo bucket que contratos por defecto; override con PAYROLL_RECEIPTS_BUCKET */
const PAYROLL_RECEIPTS_BUCKET =
  process.env.PAYROLL_RECEIPTS_BUCKET ?? 'contracts';

const PAYROLL_RECEIPTS_PREFIX = 'payroll-receipts';

/** Máximo de trabajadores por render HTML→PDF; lotes mayores se fusionan en un solo buffer. */
const MAX_PDF_WORKERS = Math.max(
  1,
  Number.parseInt(process.env.MAX_PDF_WORKERS ?? '150', 10) || 150
);

/**
 * Por encima de este umbral no se genera el PDF combinado en la petición HTTP:
 * se encola un job en background y se devuelve jobId (202).
 */
const MAX_SAFE_WORKERS = Math.max(
  1,
  Number.parseInt(process.env.MAX_SAFE_PAYROLL_PDF_WORKERS ?? '300', 10) || 300
);

/** Si la generación supera este tiempo (ms), se registra advertencia. */
const PAYROLL_PDF_LONG_MS = Math.max(
  1000,
  Number.parseInt(process.env.PAYROLL_PDF_LONG_MS ?? '10000', 10) || 10_000
);

const COMBINED_PDF_JOB_MAX_AGE_MS = 60 * 60 * 1000;

/** Letter + márgenes acordes a @page de la plantilla de recibo */
const PAYROLL_RECEIPT_PDF_OPTIONS: GeneratePdfFromHtmlOptions = {
  format: 'Letter',
  margin: { top: '8mm', right: '10mm', bottom: '8mm', left: '10mm' },
  preferCSSPageSize: true,
  waitUntil: 'domcontentloaded',
};

function logPayrollCombinedPdfMetrics(payload: Record<string, unknown>): void {
  console.log(
    JSON.stringify({
      scope: 'payroll.combinedPdf',
      ts: new Date().toISOString(),
      ...payload,
    })
  );
}

function finishLongGenerationIfNeeded(totalMs: number): void {
  if (totalMs >= PAYROLL_PDF_LONG_MS) {
    logAppWarn('payroll.combinedPdf', 'Long PDF generation detected', {
      totalExecutionMs: totalMs,
      thresholdMs: PAYROLL_PDF_LONG_MS,
    });
  }
}

function yieldEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

/** Respuesta cuando el PDF combinado se genera en background (demasiados trabajadores). */
export type PayrollCombinedPdfQueued = {
  status: 'processing';
  message: string;
  jobId: string;
};

export type PayrollCombinedPdfQueueRejected = {
  status: 'queue_full';
  message: string;
  retryAfterSeconds: number;
};

export function isPayrollCombinedPdfQueued(
  value: Buffer | null | PayrollCombinedPdfQueued | PayrollCombinedPdfQueueRejected
): value is PayrollCombinedPdfQueued {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Buffer.isBuffer(value) &&
    'status' in value &&
    (value as PayrollCombinedPdfQueued).status === 'processing'
  );
}

export function isPayrollCombinedPdfQueueRejected(
  value: Buffer | null | PayrollCombinedPdfQueued | PayrollCombinedPdfQueueRejected
): value is PayrollCombinedPdfQueueRejected {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Buffer.isBuffer(value) &&
    'status' in value &&
    (value as PayrollCombinedPdfQueueRejected).status === 'queue_full'
  );
}

type CombinedPdfJobState = {
  payrollId: string;
  organizationId: string;
  mode: 'all' | 'items';
  payrollItemIds?: string[];
  status: 'pending' | 'completed' | 'failed';
  pdfBuffer?: Buffer;
  errorMessage?: string;
  createdAt: number;
};

/** Cola para persistir PDFs por trabajador tras generar el PDF combinado. */
export type IndividualReceiptPersistJob = {
  organizationId: string;
  payrollId: string;
  payrollItemId: string;
  workerId: string;
  filledHtml: string;
};

type PayrollReceiptPayrollContext = {
  id: string;
  weekStart: Date;
  weekEnd: Date;
  project: { name: string };
};

type PayrollReceiptItemForCombine = {
  id: string;
  daysWorked: number;
  amount: Decimal;
  bonus: Decimal | null;
  discount: Decimal | null;
  infonavit: Decimal | null;
  imss?: Decimal | null;
  notes?: string | null;
  worker: {
    id: string;
    name: string;
    position: string;
    weeklySalary: Decimal;
    rfc: string | null;
    curp: string | null;
    nss: string | null;
  } | null;
};

const combinedPdfJobs = new Map<string, CombinedPdfJobState>();
const MAX_COMBINED_PDF_JOBS = Math.max(
  1,
  Number.parseInt(process.env.MAX_COMBINED_PDF_JOBS ?? '20', 10) || 20
);

function cleanupOldCombinedPdfJobs(): void {
  const now = Date.now();
  for (const [id, rec] of combinedPdfJobs) {
    if (now - rec.createdAt > COMBINED_PDF_JOB_MAX_AGE_MS) {
      combinedPdfJobs.delete(id);
    }
  }
}

async function fetchPayrollForCombinedReceipts(
  payrollId: string,
  organizationId: string,
  mode: 'all' | 'items',
  payrollItemIds?: string[]
) {
  return prisma.payroll.findFirst({
    where: {
      id: payrollId,
      project: { organizationId },
    },
    include: {
      project: { select: { name: true } },
      items: {
        ...(mode === 'items' && payrollItemIds?.length
          ? { where: { id: { in: payrollItemIds } } }
          : {}),
        include: {
          worker: {
            select: {
              id: true,
              name: true,
              position: true,
              weeklySalary: true,
              rfc: true,
              curp: true,
              nss: true,
            },
          },
        },
      },
    },
  });
}

function countWorkersInItems(items: PayrollReceiptItemForCombine[]): number {
  let n = 0;
  for (const it of items) {
    if (it.worker) n += 1;
  }
  return n;
}

function enqueueCombinedPayrollPdfJob(params: {
  payrollId: string;
  organizationId: string;
  mode: 'all' | 'items';
  payrollItemIds?: string[];
}): PayrollCombinedPdfQueued | PayrollCombinedPdfQueueRejected {
  cleanupOldCombinedPdfJobs();
  if (combinedPdfJobs.size >= MAX_COMBINED_PDF_JOBS) {
    logAppWarn('payrollReceipt.combinedPdfJob', 'Combined PDF job store is full', {
      payrollId: params.payrollId,
      organizationId: params.organizationId,
      mode: params.mode,
      jobsInMemory: combinedPdfJobs.size,
      maxJobsInMemory: MAX_COMBINED_PDF_JOBS,
    });
    return {
      status: 'queue_full',
      message:
        'Hay demasiados PDFs de nómina en proceso. Intenta de nuevo en unos minutos.',
      retryAfterSeconds: 60,
    };
  }

  const jobId = randomUUID();
  const state: CombinedPdfJobState = {
    payrollId: params.payrollId,
    organizationId: params.organizationId,
    mode: params.mode,
    payrollItemIds: params.payrollItemIds,
    status: 'pending',
    createdAt: Date.now(),
  };

  combinedPdfJobs.set(jobId, state);
  const queued = payrollQueue.add(() => executeCombinedPayrollPdfJob(jobId), {
    id: jobId,
    scope: 'payrollReceipt.combinedPdfJob',
  });

  if (!queued.accepted) {
    combinedPdfJobs.delete(jobId);
    logAppWarn('payrollReceipt.combinedPdfJob', 'Combined PDF job rejected', {
      payrollId: params.payrollId,
      organizationId: params.organizationId,
      mode: params.mode,
      pending: queued.pending,
      running: queued.running,
      maxPending: queued.maxPending,
    });
    return {
      status: 'queue_full',
      message:
        'La cola de PDFs está saturada. Intenta de nuevo en unos minutos.',
      retryAfterSeconds: 60,
    };
  }

  logAppInfo('payrollReceipt.combinedPdfJob', 'Combined PDF job queued', {
    jobId,
    payrollId: params.payrollId,
    organizationId: params.organizationId,
    mode: params.mode,
    pending: queued.pending,
    running: queued.running,
    concurrency: queued.concurrency,
  });

  return {
    status: 'processing',
    message: 'Payroll PDF is being generated',
    jobId,
  };
}

async function executeCombinedPayrollPdfJob(jobId: string): Promise<void> {
  const job = combinedPdfJobs.get(jobId);
  if (!job || job.status !== 'pending') return;
  const startedAt = Date.now();

  logAppInfo('payrollReceipt.combinedPdfJob', 'Combined PDF job started', {
    jobId,
    payrollId: job.payrollId,
    organizationId: job.organizationId,
    mode: job.mode,
  });

  const payroll = await fetchPayrollForCombinedReceipts(
    job.payrollId,
    job.organizationId,
    job.mode,
    job.payrollItemIds
  );

  if (!payroll || payroll.items.length === 0) {
    job.status = 'failed';
    job.errorMessage = 'Nómina no encontrada o sin ítems';
    logAppWarn('payrollReceipt.combinedPdfJob', 'Combined PDF job failed validation', {
      jobId,
      payrollId: job.payrollId,
      organizationId: job.organizationId,
      mode: job.mode,
      reason: 'payroll_not_found_or_empty',
    });
    return;
  }

  const items = payroll.items as PayrollReceiptItemForCombine[];
  const workerCount = countWorkersInItems(items);
  if (workerCount === 0) {
    job.status = 'failed';
    job.errorMessage = 'Sin trabajadores con recibo válido';
    logAppWarn('payrollReceipt.combinedPdfJob', 'Combined PDF job failed validation', {
      jobId,
      payrollId: job.payrollId,
      organizationId: job.organizationId,
      mode: job.mode,
      reason: 'no_valid_workers',
    });
    return;
  }

  try {
    const { pdfBuffer, jobs, combinedTimeMs } = await generateCombinedPayrollPdf(
      payroll,
      job.organizationId,
      items
    );

    if (jobs.length === 0) {
      await persistPayrollProcessingMetric({
        payrollId: payroll.id,
        organizationId: job.organizationId,
        employeesCount: 0,
        combinedTimeMs,
        backgroundTimeMs: 0,
        totalTimeMs: combinedTimeMs,
      });
    } else {
      await scheduleIndividualReceiptsPersist(jobs, combinedTimeMs);
    }

    job.status = 'completed';
    job.pdfBuffer = pdfBuffer ?? undefined;
    logAppInfo('payrollReceipt.combinedPdfJob', 'Combined PDF job completed', {
      jobId,
      payrollId: job.payrollId,
      organizationId: job.organizationId,
      mode: job.mode,
      workers: workerCount,
      durationMs: Date.now() - startedAt,
      pdfBytes: pdfBuffer?.length ?? 0,
    });
  } catch (err) {
    job.status = 'failed';
    job.errorMessage =
      err instanceof Error ? err.message : String(err);
    logAppError(
      'payrollReceipt.combinedPdfJob',
      err instanceof Error ? err : new Error(String(err)),
      {
        jobId,
        payrollId: job.payrollId,
        organizationId: job.organizationId,
        mode: job.mode,
        durationMs: Date.now() - startedAt,
      }
    );
  }
}

export type PayrollCombinedPdfJobPollResult =
  | { kind: 'notFound' }
  | { kind: 'pending' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; pdfBuffer: Buffer };

/**
 * Estado de un job de PDF combinado (misma org y nómina que la petición).
 */
export function getPayrollCombinedPdfJobPollResult(
  jobId: string,
  payrollId: string,
  organizationId: string
): PayrollCombinedPdfJobPollResult {
  cleanupOldCombinedPdfJobs();
  const job = combinedPdfJobs.get(jobId);
  if (
    !job ||
    job.payrollId !== payrollId ||
    job.organizationId !== organizationId
  ) {
    return { kind: 'notFound' };
  }
  if (job.status === 'pending') return { kind: 'pending' };
  if (job.status === 'failed') {
    return {
      kind: 'failed',
      message: job.errorMessage ?? 'Error desconocido',
    };
  }
  if (job.pdfBuffer) {
    const pdfBuffer = job.pdfBuffer;
    combinedPdfJobs.delete(jobId);
    return { kind: 'ready', pdfBuffer };
  }
  return { kind: 'failed', message: 'PDF no disponible' };
}

/** Evita encolar otro job de persistencia mientras uno ya está en cola / ejecutándose para la misma nómina. */
const activePayrollJobs = new Set<string>();

/** ISO 8601: número de semana y año de esa semana (basado en el lunes de la semana del periodo). */
function isoWeekAndYearFromDate(date: Date): { week: number; year: number } {
  const target = new Date(date.valueOf());
  const dayNr = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
  }
  const week = 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);
  return { week, year: target.getFullYear() };
}

/**
 * Sube el PDF del recibo y crea fila de trazabilidad.
 */
async function persistPayrollReceiptFromBuffer(params: {
  organizationId: string;
  payrollId: string;
  payrollItemId: string;
  workerId: string;
  pdfBuffer: Buffer;
}): Promise<void> {
  const receiptId = randomUUID();
  const storagePath = `${PAYROLL_RECEIPTS_PREFIX}/${params.organizationId}/${params.payrollId}/${receiptId}.pdf`;
  const { error } = await supabase.storage
    .from(PAYROLL_RECEIPTS_BUCKET)
    .upload(storagePath, params.pdfBuffer, {
      contentType: 'application/pdf',
      upsert: false,
    });

  if (error) {
    throw new Error(`Error al subir recibo a storage: ${error.message}`);
  }

  const { data: urlData } = supabase.storage
    .from(PAYROLL_RECEIPTS_BUCKET)
    .getPublicUrl(storagePath);
  const pdfPath = urlData.publicUrl;

  await prisma.payrollReceipt.create({
    data: {
      id: receiptId,
      payrollId: params.payrollId,
      payrollItemId: params.payrollItemId,
      workerId: params.workerId,
      pdfPath,
    },
  });
}

function getPaidDays(daysWorked: number): number {
  return daysWorked === 6 ? 7 : daysWorked;
}

function formatCurrency(amount: Decimal | number): string {
  const n = typeof amount === 'number' ? amount : Number(amount);
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(n);
}

function formatDate(d: Date): string {
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Resalta palabras clave ya escapadas (seguro para HTML). */
function highlightReceiptNoteKeywords(escapedLine: string): string {
  return escapedLine.replace(
    /\b(BONO|DESCUENTO|AJUSTE)\b/gi,
    '<strong>$1</strong>'
  );
}

/**
 * Notas del ítem de nómina → HTML para el panel «Comentarios» (multilínea, sin recorte).
 */
function formatReceiptItemNotesForPanel(raw: string | null | undefined): string {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return '<span class="comments-empty">—</span>';
  }
  const lines = trimmed.split(/\r?\n/);
  return lines
    .map((line) => highlightReceiptNoteKeywords(escapeHtml(line)))
    .join('<br />');
}

type ReceiptVars = Record<string, string>;

function buildReceiptVars(
  payroll: { id: string; project: { name: string }; weekStart: Date; weekEnd: Date },
  item: {
    id: string;
    daysWorked: number;
    amount: Decimal;
    bonus: Decimal | null;
    discount: Decimal | null;
    infonavit: Decimal | null;
    imss?: Decimal | null;
    notes?: string | null;
  },
  worker: {
    name: string;
    position: string;
    rfc: string | null;
    curp: string | null;
    nss: string | null;
    weeklySalary: Decimal;
  }
): ReceiptVars {
  const weeklySalary = new Decimal(worker.weeklySalary);
  const dailyRate = weeklySalary.div(7);
  const paidDays = getPaidDays(item.daysWorked);
  const baseAmount = dailyRate.mul(paidDays);
  const bonus = item.bonus ?? new Decimal(0);
  const discount = item.discount ?? new Decimal(0);
  const infonavit = item.infonavit ?? new Decimal(0);
  const imss = item.imss ?? new Decimal(0);

  const totalPercepciones = baseAmount.plus(bonus);
  const totalDeducciones = discount.plus(imss).plus(infonavit);

  const percepcionesRows: string[] = [];
  percepcionesRows.push(
    `<tr><td>Salario (${paidDays} días pagados)</td><td class="num">${formatCurrency(baseAmount)}</td></tr>`
  );
  percepcionesRows.push(
    `<tr><td>Otros ingresos</td><td class="num">${formatCurrency(bonus)}</td></tr>`
  );

  const deduccionesRows: string[] = [
    `<tr><td>Descuentos</td><td class="num">${formatCurrency(discount)}</td></tr>`,
    `<tr><td>IMSS</td><td class="num">${formatCurrency(imss)}</td></tr>`,
    `<tr><td>INFONAVIT</td><td class="num">${formatCurrency(infonavit)}</td></tr>`,
  ];

  const folioInterno = `${payroll.id.slice(0, 8)}-${item.id.slice(0, 8)}`;
  const { week, year } = isoWeekAndYearFromDate(payroll.weekStart);

  return {
    nombre: worker.name,
    puesto: worker.position,
    rfc: worker.rfc ?? 'N/A',
    curp: worker.curp ?? 'N/A',
    nss: worker.nss ?? 'N/A',
    folio_interno: folioInterno,
    obra_nombre: payroll.project.name,
    fecha_inicio_fmt: formatDate(payroll.weekStart),
    fecha_fin_fmt: formatDate(payroll.weekEnd),
    numero_semana: String(week),
    anio_semana: String(year),
    dias_trabajados: String(item.daysWorked),
    salario_diario_formatted: formatCurrency(dailyRate),
    percepciones_html: percepcionesRows.join(''),
    deducciones_html: deduccionesRows.join(''),
    total_percepciones_formatted: formatCurrency(totalPercepciones),
    total_deducciones_formatted: formatCurrency(totalDeducciones),
    total_neto_formatted: formatCurrency(item.amount),
    item_notes_html: formatReceiptItemNotesForPanel(item.notes),
    fecha_generado: formatDate(new Date()),
  };
}

function fillReceiptTemplate(vars: ReceiptVars, templateHtml: string): string {
  let html = templateHtml;
  for (const [key, value] of Object.entries(vars)) {
    html = html.replace(new RegExp(`{{${key}}}`, 'g'), value);
  }
  return html;
}

function extractBodyContent(fullHtml: string): string {
  const m = fullHtml.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  return m ? m[1].trim() : fullHtml;
}

function extractStyleContent(fullHtml: string): string {
  const m = fullHtml.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
  return m ? m[1].trim() : '';
}

/** Dos recibos por página Letter: contenedor `.page`, mitades iguales `.receipt`. */
const COMBINED_RECEIPT_PAGE_STYLES = `
  @page { size: letter; margin: 8mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  .page {
    page-break-after: always;
    display: flex;
    flex-direction: column;
    height: 100vh;
    max-height: 100vh;
    gap: 4mm;
    overflow: hidden;
  }
  .page:last-of-type { page-break-after: auto; }
  .receipt {
    height: 50vh;
    max-height: 50vh;
    min-height: 0;
    flex: 1 1 50%;
    page-break-inside: avoid;
    break-inside: avoid;
    overflow: hidden;
    border: 1px solid #1e293b;
    padding: 2mm 3mm;
    background: #fff;
  }
  .receipt .receipt-root {
    min-height: 0;
    max-height: 100%;
    overflow: hidden;
  }
  .receipt--empty {
    border-style: dashed;
    border-color: #cbd5e1;
    background: #f8fafc;
  }
`;

function buildCombinedPayrollReceiptsDocument(
  receiptBodies: string[],
  templateStyles: string
): string {
  const pages: string[] = [];
  for (let i = 0; i < receiptBodies.length; i += 2) {
    const first = receiptBodies[i]!;
    const second = receiptBodies[i + 1];
    const secondSlot = second
      ? `<div class="receipt">${second}</div>`
      : '<div class="receipt receipt--empty" aria-hidden="true"></div>';
    pages.push(
      `<div class="page">\n  <div class="receipt">${first}</div>\n  ${secondSlot}\n</div>`
    );
  }
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Recibos de nómina</title>
  <style>
${templateStyles}
${COMBINED_RECEIPT_PAGE_STYLES}
  </style>
</head>
<body>
${pages.join('\n')}
</body>
</html>`;
}

/**
 * A) FAST: arma HTML combinado y genera un solo PDF (un render al motor).
 */
export async function generateCombinedPayrollPdf(
  payroll: PayrollReceiptPayrollContext,
  organizationId: string,
  items: PayrollReceiptItemForCombine[]
): Promise<{
  pdfBuffer: Buffer | null;
  jobs: IndividualReceiptPersistJob[];
  combinedTimeMs: number;
}> {
  const templatePath = path.join(TEMPLATES_DIR, 'payroll_receipt.html');
  const templateHtml = fs.readFileSync(templatePath, 'utf-8');
  const styles = extractStyleContent(templateHtml);

  const receiptBodies: string[] = [];
  const jobs: IndividualReceiptPersistJob[] = [];

  for (const item of items) {
    const worker = item.worker;
    if (!worker) continue;

    const vars = buildReceiptVars(payroll, item, worker);
    const filledHtml = fillReceiptTemplate(vars, templateHtml);
    receiptBodies.push(extractBodyContent(filledHtml));
    jobs.push({
      organizationId,
      payrollId: payroll.id,
      payrollItemId: item.id,
      workerId: worker.id,
      filledHtml,
    });
  }

  if (receiptBodies.length === 0) {
    return { pdfBuffer: null, jobs: [], combinedTimeMs: 0 };
  }

  const workerCount = receiptBodies.length;

  /** Caso habitual: un solo HTML → un solo PDF (sin chunking ni pdf-lib). */
  if (workerCount <= MAX_PDF_WORKERS) {
    const combinedHtml = buildCombinedPayrollReceiptsDocument(
      receiptBodies,
      styles
    );
    const start = Date.now();
    const pdfBuffer = await pdfService.generatePdfFromHtml(
      combinedHtml,
      PAYROLL_RECEIPT_PDF_OPTIONS
    );
    const combinedTimeMs = Date.now() - start;
    logPayrollCombinedPdfMetrics({
      generationPath: 'single-pass PDF generation',
      workers: workerCount,
      htmlLength: combinedHtml.length,
      renderMs: combinedTimeMs,
    });
    finishLongGenerationIfNeeded(combinedTimeMs);
    logPayrollCombinedPdfMetrics({
      summary: true,
      generationPath: 'single-pass PDF generation',
      totalWorkers: workerCount,
      totalChunks: 1,
      totalMergeSteps: 0,
      totalExecutionMs: combinedTimeMs,
    });
    return { pdfBuffer, jobs, combinedTimeMs };
  }

  /** Fallback: muchos trabajadores → varios renders y fusión incremental (sin acumular todos los buffers). */
  logAppWarn(
    'payroll.combinedPdf',
    `Chunking activated: ${workerCount} workers`,
    {
      workers: workerCount,
      maxWorkersPerChunk: MAX_PDF_WORKERS,
    }
  );

  if (workerCount > 2 * MAX_PDF_WORKERS) {
    logAppWarn(
      'payroll.combinedPdf',
      `Payroll PDF: worker count (${workerCount}) exceeds 2×MAX_PDF_WORKERS (${2 * MAX_PDF_WORKERS}); higher memory use is possible.`,
      {
        workers: workerCount,
        maxPdfWorkers: MAX_PDF_WORKERS,
        threshold2x: 2 * MAX_PDF_WORKERS,
      }
    );
  }

  let mergedBuffer: Buffer | null = null;
  let combinedTimeMs = 0;
  let chunkIndex = 0;
  const chunkCount = Math.ceil(workerCount / MAX_PDF_WORKERS);

  for (let offset = 0; offset < receiptBodies.length; offset += MAX_PDF_WORKERS) {
    const slice = receiptBodies.slice(offset, offset + MAX_PDF_WORKERS);
    const combinedHtml = buildCombinedPayrollReceiptsDocument(slice, styles);
    const chunkStart = Date.now();
    const buf = await pdfService.generatePdfFromHtml(
      combinedHtml,
      PAYROLL_RECEIPT_PDF_OPTIONS
    );
    const chunkMs = Date.now() - chunkStart;
    combinedTimeMs += chunkMs;

    mergedBuffer =
      mergedBuffer === null ? buf : await mergeTwoPdfBuffers(mergedBuffer, buf);

    logPayrollCombinedPdfMetrics({
      generationPath: 'chunked PDF generation',
      workers: workerCount,
      maxWorkersPerChunk: MAX_PDF_WORKERS,
      chunkIndex,
      chunkWorkers: slice.length,
      chunkCount,
      htmlLength: combinedHtml.length,
      renderMs: chunkMs,
    });
    chunkIndex += 1;

    if (offset + MAX_PDF_WORKERS < receiptBodies.length) {
      await yieldEventLoop();
    }
  }

  const totalMergeSteps = Math.max(0, chunkCount - 1);
  finishLongGenerationIfNeeded(combinedTimeMs);
  logPayrollCombinedPdfMetrics({
    summary: true,
    generationPath: 'chunked PDF generation',
    totalWorkers: workerCount,
    totalChunks: chunkCount,
    totalMergeSteps,
    totalExecutionMs: combinedTimeMs,
  });

  return { pdfBuffer: mergedBuffer, jobs, combinedTimeMs };
}

/**
 * B) SLOW: un PDF + fila Storage + DB por trabajador (pensado para background).
 */
export async function generateIndividualReceipts(
  jobs: IndividualReceiptPersistJob[]
): Promise<void> {
  for (const job of jobs) {
    const pdfBuffer = await pdfService.generatePdfFromHtml(
      job.filledHtml,
      PAYROLL_RECEIPT_PDF_OPTIONS
    );
    await persistPayrollReceiptFromBuffer({
      organizationId: job.organizationId,
      payrollId: job.payrollId,
      payrollItemId: job.payrollItemId,
      workerId: job.workerId,
      pdfBuffer,
    });
  }
}

async function persistPayrollProcessingMetric(params: {
  payrollId: string;
  organizationId: string;
  employeesCount: number;
  combinedTimeMs: number;
  backgroundTimeMs: number;
  totalTimeMs: number;
}): Promise<void> {
  try {
    await prisma.payrollProcessingMetric.create({ data: params });
  } catch (err) {
    logAppError(
      'payrollReceipt.processingMetric',
      err instanceof Error ? err : new Error(String(err))
    );
  }
}

async function scheduleIndividualReceiptsPersist(
  jobs: IndividualReceiptPersistJob[],
  combinedTimeMs: number
): Promise<void> {
  if (jobs.length === 0) return;
  const payrollId = jobs[0]!.payrollId;
  const organizationId = jobs[0]!.organizationId;
  const employeesCount = jobs.length;

  if (activePayrollJobs.has(payrollId)) {
    await persistPayrollProcessingMetric({
      payrollId,
      organizationId,
      employeesCount: jobs.length,
      combinedTimeMs,
      backgroundTimeMs: 0,
      totalTimeMs: combinedTimeMs,
    });
    logAppInfo('payrollReceipt.individualPersistence', 'Skipped duplicate persistence job', {
      payrollId,
      organizationId,
      employeesCount: jobs.length,
      combinedTimeMs,
    });
    return;
  }
  activePayrollJobs.add(payrollId);

  const queued = payrollQueue.add(async () => {
    const bgStart = Date.now();
    try {
      logAppInfo('payrollReceipt.individualPersistence', 'Individual receipt persistence started', {
        payrollId,
        organizationId,
        employeesCount,
      });
      await generateIndividualReceipts(jobs);
      logAppInfo('payrollReceipt.individualPersistence', 'Individual receipt persistence completed', {
        payrollId,
        organizationId,
        employeesCount,
        backgroundTimeMs: Date.now() - bgStart,
      });
    } catch (err) {
      logAppError(
        'payrollReceipt.individualPersistence',
        err instanceof Error ? err : new Error(String(err)),
        {
          payrollId,
          organizationId,
          employeesCount,
        }
      );
    } finally {
      const backgroundTimeMs = Date.now() - bgStart;
      const totalTimeMs = combinedTimeMs + backgroundTimeMs;
      await persistPayrollProcessingMetric({
        payrollId,
        organizationId,
        employeesCount,
        combinedTimeMs,
        backgroundTimeMs,
        totalTimeMs,
      });
      activePayrollJobs.delete(payrollId);
    }
  }, {
    id: `individual-${payrollId}`,
    scope: 'payrollReceipt.individualPersistence',
  });

  if (!queued.accepted) {
    activePayrollJobs.delete(payrollId);
    await persistPayrollProcessingMetric({
      payrollId,
      organizationId,
      employeesCount,
      combinedTimeMs,
      backgroundTimeMs: 0,
      totalTimeMs: combinedTimeMs,
    });
    logAppWarn('payrollReceipt.individualPersistence', 'Individual receipt persistence rejected', {
      payrollId,
      organizationId,
      employeesCount,
      pending: queued.pending,
      running: queued.running,
      maxPending: queued.maxPending,
    });
  }
}

/**
 * Generates payroll receipt PDF for a worker.
 * Returns null if payroll/worker not found or not in organization.
 */
export async function generatePayrollReceipt(
  payrollId: string,
  workerId: string,
  organizationId: string
): Promise<Buffer | null> {
  const payroll = await prisma.payroll.findFirst({
    where: {
      id: payrollId,
      project: { organizationId },
    },
    include: {
      project: { select: { name: true } },
      items: {
        where: { workerId },
        include: {
          worker: {
            select: {
              id: true,
              name: true,
              position: true,
              weeklySalary: true,
              rfc: true,
              curp: true,
              nss: true,
            },
          },
        },
      },
    },
  });

  if (!payroll || payroll.items.length === 0) return null;

  const item = payroll.items[0];
  const worker = item.worker;
  if (!worker) return null;

  const templatePath = path.join(TEMPLATES_DIR, 'payroll_receipt.html');
  const templateHtml = fs.readFileSync(templatePath, 'utf-8');

  const vars = buildReceiptVars(payroll, item, worker);
  const html = fillReceiptTemplate(vars, templateHtml);

  const pdfBuffer = await pdfService.generatePdfFromHtml(
    html,
    PAYROLL_RECEIPT_PDF_OPTIONS
  );

  await persistPayrollReceiptFromBuffer({
    organizationId,
    payrollId,
    payrollItemId: item.id,
    workerId: worker.id,
    pdfBuffer,
  });

  return pdfBuffer;
}

/**
 * Generates a single PDF containing all receipts for the payroll.
 * Returns null if payroll not found or not in organization.
 * Si hay más de MAX_SAFE_WORKERS trabajadores, devuelve job asíncrono (no genera PDF en esta petición).
 */
export async function generatePayrollReceiptsPdf(
  payrollId: string,
  organizationId: string
): Promise<Buffer | null | PayrollCombinedPdfQueued | PayrollCombinedPdfQueueRejected> {
  const payroll = await fetchPayrollForCombinedReceipts(
    payrollId,
    organizationId,
    'all'
  );

  if (!payroll || payroll.items.length === 0) return null;

  const items = payroll.items as PayrollReceiptItemForCombine[];
  const workerCount = countWorkersInItems(items);
  if (workerCount === 0) return null;

  if (workerCount > MAX_SAFE_WORKERS) {
    logPayrollCombinedPdfMetrics({
      asyncFallback: true,
      reason: 'workers_exceed_max_safe',
      workers: workerCount,
      maxSafeWorkers: MAX_SAFE_WORKERS,
    });
    return enqueueCombinedPayrollPdfJob({
      payrollId,
      organizationId,
      mode: 'all',
    });
  }

  const { pdfBuffer, jobs, combinedTimeMs } = await generateCombinedPayrollPdf(
    payroll,
    organizationId,
    items
  );
  if (jobs.length === 0) {
    await persistPayrollProcessingMetric({
      payrollId: payroll.id,
      organizationId,
      employeesCount: 0,
      combinedTimeMs,
      backgroundTimeMs: 0,
      totalTimeMs: combinedTimeMs,
    });
    return pdfBuffer;
  }
  await scheduleIndividualReceiptsPersist(jobs, combinedTimeMs);
  return pdfBuffer;
}

/**
 * Generates a single PDF containing receipts only for the specified payroll items.
 * Returns null if payroll not found, items don't belong to payroll, or not in organization.
 * Si hay más de MAX_SAFE_WORKERS trabajadores, devuelve job asíncrono.
 */
export async function generatePayrollReceiptsForItems(
  payrollId: string,
  payrollItemIds: string[],
  organizationId: string
): Promise<Buffer | null | PayrollCombinedPdfQueued | PayrollCombinedPdfQueueRejected> {
  if (!payrollItemIds.length) return null;

  const payroll = await fetchPayrollForCombinedReceipts(
    payrollId,
    organizationId,
    'items',
    payrollItemIds
  );

  if (!payroll || payroll.items.length === 0) return null;

  const items = payroll.items as PayrollReceiptItemForCombine[];
  const workerCount = countWorkersInItems(items);
  if (workerCount === 0) return null;

  if (workerCount > MAX_SAFE_WORKERS) {
    logPayrollCombinedPdfMetrics({
      asyncFallback: true,
      reason: 'workers_exceed_max_safe',
      workers: workerCount,
      maxSafeWorkers: MAX_SAFE_WORKERS,
    });
    return enqueueCombinedPayrollPdfJob({
      payrollId,
      organizationId,
      mode: 'items',
      payrollItemIds,
    });
  }

  const { pdfBuffer, jobs, combinedTimeMs } = await generateCombinedPayrollPdf(
    payroll,
    organizationId,
    items
  );
  if (jobs.length === 0) {
    await persistPayrollProcessingMetric({
      payrollId: payroll.id,
      organizationId,
      employeesCount: 0,
      combinedTimeMs,
      backgroundTimeMs: 0,
      totalTimeMs: combinedTimeMs,
    });
    return pdfBuffer;
  }
  await scheduleIndividualReceiptsPersist(jobs, combinedTimeMs);
  return pdfBuffer;
}

export type PayrollReceiptHistoryRow = {
  id: string;
  payrollId: string;
  payrollItemId: string;
  workerId: string;
  pdfPath: string;
  createdAt: Date;
  worker: { id: string; name: string } | null;
};

/**
 * Historial de recibos persistidos para una nómina (más recientes primero).
 */
export async function listPayrollReceiptsHistory(
  payrollId: string,
  organizationId: string
): Promise<PayrollReceiptHistoryRow[]> {
  const rows = await prisma.payrollReceipt.findMany({
    where: {
      payrollId,
      payroll: { project: { organizationId } },
    },
    orderBy: { createdAt: 'desc' },
    include: {
      worker: { select: { id: true, name: true } },
    },
  });
  return rows;
}
