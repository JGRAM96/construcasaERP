/**
 * Exportación “humana” de empresa en Excel (.xlsx).
 *
 * Filosofía alineada con GET /projects/:id/export-summary:
 * - Una sola descarga entendible en Excel, no un volcado técnico.
 * - Sin JSON anidado, sin contratos completos, sin URLs internas de storage.
 * - Sin RFC/CURP/NSS en hojas (dato sensible; la app sigue siendo la fuente legal).
 * - Límites de filas en historiales para evitar archivos enormes y abrumar al usuario.
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { prisma } from '../../../core/db/prisma';

/** Coincide con la idea del resumen por obra: pocos movimientos recientes, no todo el ledger. */
const MAX_FINANCIAL_MOVEMENT_ROWS = 50;

/** Últimas nóminas a nivel empresa (por fecha de semana). */
const MAX_PAYROLL_ROWS = 40;

const MAX_PROJECT_ROWS = 100;
const MAX_WORKER_ROWS = 500;
const MAX_SUPPLIER_ROWS = 200;

const CURRENCY_FMT = '"$"#,##0.00';
const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE8E8E8' },
};
const BRAND_COLOR = { argb: 'FF6B7280' };
const BRAND_URL = 'https://tuvia.com.mx';

function resolveTuviaLogoPath(): string {
  return path.join(__dirname, '..', '..', '..', 'assets', 'tuvia-logo.png');
}

function formatDateCell(value: unknown): string {
  if (value == null) return '—';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '—';
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string' && value.trim()) return value.slice(0, 10);
  return String(value);
}

function toMoney(value: unknown): number {
  if (value == null) return Number.NaN;
  if (typeof value === 'number') return Number.isNaN(value) ? Number.NaN : value;
  if (typeof value === 'object' && value !== null && 'toString' in value) {
    const n = parseFloat((value as { toString: () => string }).toString());
    return Number.isNaN(n) ? Number.NaN : n;
  }
  return Number.NaN;
}

function cellMoney(value: unknown): number | string {
  const n = toMoney(value);
  return Number.isNaN(n) ? '—' : n;
}

function sanitizeOrgNameForFilename(name: string): string {
  const s = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return s || 'empresa';
}

export async function buildOrganizationExportXlsxBuffer(
  organizationId: string
): Promise<{ buffer: Buffer; downloadFilename: string } | null> {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, name: true, planType: true, createdAt: true },
  });

  if (!organization) {
    return null;
  }

  const [projects, workers, suppliers, payrollTotalCount, movements, recentPayrolls] =
    await Promise.all([
      prisma.project.findMany({
        where: { organizationId },
        select: {
          name: true,
          clientName: true,
          status: true,
          startDate: true,
          endDate: true,
          budgetAmount: true,
          location: true,
        },
        orderBy: { createdAt: 'desc' },
        take: MAX_PROJECT_ROWS,
      }),
      prisma.worker.findMany({
        where: { organizationId },
        select: {
          name: true,
          position: true,
          weeklySalary: true,
          active: true,
        },
        orderBy: { name: 'asc' },
        take: MAX_WORKER_ROWS,
      }),
      prisma.supplier.findMany({
        where: { organizationId },
        select: { name: true, phone: true },
        orderBy: { name: 'asc' },
        take: MAX_SUPPLIER_ROWS,
      }),
      prisma.payroll.count({
        where: { project: { organizationId } },
      }),
      prisma.financialMovement.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: MAX_FINANCIAL_MOVEMENT_ROWS,
        select: {
          createdAt: true,
          concept: true,
          type: true,
          amount: true,
          project: { select: { name: true } },
        },
      }),
      prisma.payroll.findMany({
        where: { project: { organizationId } },
        orderBy: { weekStart: 'desc' },
        take: MAX_PAYROLL_ROWS,
        select: {
          weekStart: true,
          weekEnd: true,
          totalAmount: true,
          status: true,
          project: { select: { name: true } },
        },
      }),
    ]);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Tuvia';
  wb.created = new Date();

  const mainTitleStyle = { bold: true, size: 16, color: { argb: 'FF111827' } } as const;
  const sectionFont = { bold: true, size: 11 } as const;
  const noteFont = { size: 10, color: { argb: 'FF4B5563' }, italic: true } as const;
  const brandFont = { size: 9, color: BRAND_COLOR } as const;

  // ——— Hoja portada / empresa ———
  const wsEmpresa = wb.addWorksheet('Empresa', {
    pageSetup: { paperSize: 9, orientation: 'portrait' },
  });
  wsEmpresa.headerFooter = {
    oddFooter: '&L&C Tuvia — Software de gestión de obra &R tuvia.com.mx',
  };
  wsEmpresa.getColumn(1).width = 36;
  wsEmpresa.getColumn(2).width = 42;

  const logoPath = resolveTuviaLogoPath();
  if (existsSync(logoPath)) {
    try {
      const imageId = wb.addImage({
        base64: readFileSync(logoPath).toString('base64'),
        extension: 'png',
      });
      wsEmpresa.addImage(imageId, {
        tl: { col: 0, row: 0 },
        ext: { width: 44, height: 44 },
      });
    } catch (e) {
      console.warn('[organizationExportXlsx] logo omitido', e);
    }
  }

  let row = 1;
  wsEmpresa.getCell('B1').value = 'Generado con Tuvia';
  wsEmpresa.getCell('B1').font = brandFont;
  wsEmpresa.getCell('B2').value = { text: BRAND_URL, hyperlink: BRAND_URL };
  wsEmpresa.getCell('B2').font = { ...brandFont, underline: true };
  row = 3;
  wsEmpresa.mergeCells(`A${row}:B${row}`);
  wsEmpresa.getCell(`A${row}`).value = 'Resumen de empresa';
  wsEmpresa.getCell(`A${row}`).font = mainTitleStyle;
  row++;
  wsEmpresa.mergeCells(`A${row}:B${row}`);
  wsEmpresa.getCell(`A${row}`).value = organization.name;
  wsEmpresa.getCell(`A${row}`).font = { size: 13, bold: true };
  row++;
  const generatedAtLabel = new Date().toLocaleString('es-MX', {
    dateStyle: 'long',
    timeStyle: 'short',
  });
  wsEmpresa.mergeCells(`A${row}:B${row}`);
  wsEmpresa.getCell(`A${row}`).value = `Generado: ${generatedAtLabel}`;
  wsEmpresa.getCell(`A${row}`).font = { size: 10, color: { argb: 'FF4B5563' } };
  row += 2;

  const addKV = (label: string, value: string | number) => {
    wsEmpresa.getCell(`A${row}`).value = label;
    wsEmpresa.getCell(`B${row}`).value = value;
    row++;
  };

  addKV('Plan', String(organization.planType ?? '—'));
  addKV('Alta en Tuvia', formatDateCell(organization.createdAt));
  addKV('Obras en este archivo', projects.length);
  addKV('Personal en este archivo', workers.length);
  addKV('Proveedores en este archivo', suppliers.length);
  addKV('Total de nóminas (historial)', payrollTotalCount);
  row++;

  wsEmpresa.mergeCells(`A${row}:B${row}`);
  wsEmpresa.getCell(`A${row}`).value =
    'Este archivo es un resumen para consulta rápida. No incluye contratos legales completos, PDFs de recibos ni todos los movimientos del sistema.';
  wsEmpresa.getCell(`A${row}`).font = noteFont;
  wsEmpresa.getCell(`A${row}`).alignment = { wrapText: true };
  row++;
  wsEmpresa.mergeCells(`A${row}:B${row}`);
  wsEmpresa.getCell(`A${row}`).value = `Movimientos financieros: solo los últimos ${MAX_FINANCIAL_MOVEMENT_ROWS}. Nóminas: solo las últimas ${MAX_PAYROLL_ROWS}. Para el detalle financiero de una obra, usa “Exportar resumen” desde esa obra.`;
  wsEmpresa.getCell(`A${row}`).font = noteFont;
  wsEmpresa.getCell(`A${row}`).alignment = { wrapText: true };

  const addTableSheet = (
    name: string,
    headers: string[],
    rows: (string | number | boolean)[][]
  ) => {
    const ws = wb.addWorksheet(name, {
      pageSetup: { paperSize: 9, orientation: 'landscape' },
    });
    const hr = ws.addRow(headers);
    hr.eachCell((c) => {
      c.font = sectionFont;
      c.fill = HEADER_FILL;
    });
    for (const r of rows) {
      const excelRow = ws.addRow(r);
      excelRow.eachCell((cell, colNumber) => {
        const header = headers[colNumber - 1];
        const v = cell.value;
        if (
          typeof v === 'number' &&
          !Number.isNaN(v) &&
          header &&
          (header.includes('MXN') || header.includes('Salario') || header.includes('Total'))
        ) {
          cell.numFmt = CURRENCY_FMT;
        }
      });
    }
    ws.columns.forEach((col) => {
      let max = 12;
      col.eachCell?.({ includeEmpty: false }, (cell) => {
        const len = cell.value != null ? String(cell.value).length : 0;
        max = Math.min(48, Math.max(max, len + 2));
      });
      col.width = max;
    });
  };

  addTableSheet(
    'Obras',
    ['Obra', 'Cliente', 'Estado', 'Inicio', 'Fin', 'Presupuesto (MXN)', 'Ubicación'],
    projects.map((p) => [
      p.name,
      p.clientName,
      p.status,
      formatDateCell(p.startDate),
      formatDateCell(p.endDate),
      cellMoney(p.budgetAmount),
      (p.location ?? '—').slice(0, 120),
    ])
  );

  addTableSheet(
    'Personal',
    ['Nombre', 'Puesto', 'Salario semanal (MXN)', 'Activo'],
    workers.map((w) => [
      w.name,
      w.position,
      cellMoney(w.weeklySalary),
      w.active ? 'Sí' : 'No',
    ])
  );

  addTableSheet(
    'Proveedores',
    ['Nombre', 'Teléfono'],
    suppliers.map((s) => [s.name, s.phone ?? '—'])
  );

  addTableSheet(
    'Nóminas recientes',
    ['Semana inicio', 'Semana fin', 'Obra', 'Total (MXN)', 'Estado'],
    recentPayrolls.map((p) => [
      formatDateCell(p.weekStart),
      formatDateCell(p.weekEnd),
      p.project.name,
      cellMoney(p.totalAmount),
      p.status,
    ])
  );

  addTableSheet(
    'Movimientos recientes',
    ['Fecha', 'Obra', 'Concepto', 'Tipo', 'Monto (MXN)'],
    movements.map((m) => [
      formatDateCell(m.createdAt),
      m.project.name,
      (m.concept ?? '').slice(0, 200),
      String(m.type),
      cellMoney(m.amount),
    ])
  );

  const raw = await wb.xlsx.writeBuffer();
  const buffer = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
  const safe = sanitizeOrgNameForFilename(organization.name);
  const dateStr = new Date().toISOString().slice(0, 10);
  const downloadFilename = `export-${safe}-${dateStr}-tuvia.xlsx`;

  return { buffer, downloadFilename };
}
