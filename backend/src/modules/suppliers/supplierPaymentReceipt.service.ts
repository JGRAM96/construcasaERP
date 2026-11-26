/**
 * Recibo PDF de pago a proveedor (plantilla supplier_payment_receipt.html).
 */

import path from 'path';
import fs from 'fs';
import { prisma } from '../../core/db/prisma';
import { Decimal } from '@prisma/client/runtime/library';
import { pdfService } from '../pdf/services/pdf.service';

const TEMPLATES_DIR =
  process.env.TEMPLATES_DIR ?? path.join(process.cwd(), 'templates');

const TEMPLATE_FILE = 'supplier_payment_receipt.html';

function formatCurrency(amount: Decimal | number): string {
  const n = typeof amount === 'number' ? amount : Number(amount);
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    maximumFractionDigits: 2,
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

/**
 * Carga el pago y construye el HTML del recibo (sin generar PDF).
 */
export async function buildSupplierPaymentReceiptHtml(
  paymentId: string,
  organizationId: string
): Promise<string | null> {
  const row = await prisma.supplierPayment.findFirst({
    where: { id: paymentId, organizationId },
    include: {
      supplier: { select: { name: true } },
      purchaseOrder: {
        select: {
          id: true,
          project: { select: { name: true } },
        },
      },
    },
  });

  if (!row) return null;

  const templatePath = path.join(TEMPLATES_DIR, TEMPLATE_FILE);
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Plantilla ${TEMPLATE_FILE} no encontrada`);
  }
  const templateHtml = fs.readFileSync(templatePath, 'utf-8');

  const vars: Record<string, string> = {
    proveedor: row.supplier.name,
    pedido: `Pedido ${row.purchaseOrderId}`,
    obra: row.purchaseOrder.project.name,
    monto: formatCurrency(row.amount),
    concepto: row.concept?.trim() ? row.concept.trim() : '—',
    fecha: formatDate(row.paymentDate),
    firma: 'Firma y nombre quien recibe',
  };

  return fillTemplate(templateHtml, vars);
}

/**
 * Genera el PDF del recibo (media carta, @page en plantilla).
 */
export async function generateSupplierPaymentReceiptPdf(
  paymentId: string,
  organizationId: string
): Promise<Buffer | null> {
  const html = await buildSupplierPaymentReceiptHtml(paymentId, organizationId);
  if (!html) return null;

  return pdfService.generatePdfFromHtml(html, {
    preferCSSPageSize: true,
    margin: { top: '0', right: '0', bottom: '0', left: '0' },
  });
}
