/**
 * Recibos de pago de subcontratos (PDF + Supabase).
 * Plantilla canónica: templates/subcontract_receipt.html
 */

import path from 'path';
import fs from 'fs';
import { prisma } from '../../../core/db/prisma';
import { Decimal } from '@prisma/client/runtime/library';
import { pdfService } from '../../pdf/services/pdf.service';
import { supabase } from '../../../core/supabase/client';
import { subcontractPaymentTypeToLabel } from '../../../mappers/subcontract.mapper';

const TEMPLATES_DIR =
  process.env.TEMPLATES_DIR ?? path.join(process.cwd(), 'templates');

const STORAGE_BUCKET =
  process.env.SUBCONTRACT_RECEIPTS_BUCKET ??
  process.env.PAYROLL_RECEIPTS_BUCKET ??
  'contracts';

const STORAGE_PREFIX = 'subcontract-receipts';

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

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fillTemplate(templateHtml: string, vars: Record<string, string>): string {
  let html = templateHtml;
  for (const [key, value] of Object.entries(vars)) {
    html = html.replace(new RegExp(`{{${key}}}`, 'g'), escapeHtml(value));
  }
  return html;
}

export type GenerateSubcontractReceiptResult = {
  pdfBuffer: Buffer;
  pdfUrl: string;
  paymentId: string;
};

/**
 * Genera el PDF del recibo de un pago de subcontrato, lo sube a Storage
 * y guarda `receiptPdfPath` en el pago.
 */
export async function generateSubcontractReceipt(
  paymentId: string,
  organizationId: string
): Promise<GenerateSubcontractReceiptResult | null> {
  const payment = await prisma.subcontractPayment.findFirst({
    where: {
      id: paymentId,
      subcontract: { project: { organizationId } },
    },
    include: {
      subcontract: {
        include: {
          project: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!payment) return null;

  const templatePath = path.join(TEMPLATES_DIR, 'subcontract_receipt.html');
  if (!fs.existsSync(templatePath)) {
    throw new Error('Plantilla subcontract_receipt.html no encontrada');
  }
  const templateHtml = fs.readFileSync(templatePath, 'utf-8');

  const vars: Record<string, string> = {
    nombre_subcontrato: payment.subcontract.name,
    monto: formatCurrency(payment.amount),
    tipo: subcontractPaymentTypeToLabel(payment.type),
    fecha: formatDate(payment.date),
    obra: payment.subcontract.project.name,
  };

  const html = fillTemplate(templateHtml, vars);
  const pdfBuffer = await pdfService.generatePdfFromHtml(html);

  const projectId = payment.subcontract.projectId;
  const storagePath = `${STORAGE_PREFIX}/${organizationId}/${projectId}/${paymentId}.pdf`;

  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(storagePath, pdfBuffer, {
    contentType: 'application/pdf',
    upsert: true,
  });

  if (error) {
    throw new Error(`Error al subir recibo a storage: ${error.message}`);
  }

  const { data: urlData } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath);
  const pdfUrl = urlData.publicUrl;

  const payUp = await prisma.subcontractPayment.updateMany({
    where: {
      id: paymentId,
      subcontract: { project: { organizationId } },
    },
    data: { receiptPdfPath: pdfUrl },
  });
  if (payUp.count !== 1) {
    throw new Error('No se pudo actualizar el pago con la URL del recibo');
  }

  return { pdfBuffer, pdfUrl, paymentId };
}
