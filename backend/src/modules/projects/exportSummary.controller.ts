/**
 * GET /projects/:id/export-summary — Resumen de obra en Excel (ligero).
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import ExcelJS from 'exceljs';
import {
  getProjectById,
  getProjectCostSummary,
  getProjectFinancialMovements,
} from '../construction/projects/projects.service';
import { listPayrollsForProject } from '../construction/payroll/payroll.service';
import { listWorkersForProject } from '../construction/workers/workers.service';

function getReadableErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Error desconocido';
}

function formatDateForCell(value: unknown): string {
  if (value == null) return '—';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '—';
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string' && value.trim()) return value.slice(0, 10);
  return String(value);
}

function toNumber(value: unknown): number {
  if (value == null) return Number.NaN;
  if (typeof value === 'number' && !Number.isNaN(value)) return value;
  if (typeof value === 'string') {
    const n = parseFloat(value);
    return Number.isNaN(n) ? Number.NaN : n;
  }
  return Number.NaN;
}

const CURRENCY_FMT = '"$"#,##0.00';
const PERCENT_FMT = '0.00%';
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

/** Nombre de archivo seguro: espacios → guión, sin caracteres raros para Content-Disposition. */
function sanitizeProjectNameForExportFilename(name: string): string {
  const s = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return s || 'obra';
}

/**
 * GET /projects/:id/export-summary
 * Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
 */
export async function exportProjectSummary(req: Request, res: Response): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message:
          'Debes pertenecer a una organización. Envía X-Organization-Id o únete a una organización.',
      });
      return;
    }

    const id = req.params['id'];
    if (!id || typeof id !== 'string') {
      res.status(400).json({ error: 'Bad request', message: 'Falta el id de proyecto' });
      return;
    }

    const project = await getProjectById(id, organizationId);
    if (!project) {
      res.status(404).json({ error: 'Not found', message: 'Proyecto no encontrado' });
      return;
    }

    const [costSummary, workers, payrolls, movements] = await Promise.all([
      getProjectCostSummary(id, organizationId),
      listWorkersForProject(id, organizationId),
      listPayrollsForProject(id, organizationId),
      getProjectFinancialMovements(id, organizationId),
    ]);

    const workersList = workers ?? [];
    const payrollsList = payrolls ?? [];
    const movementsList = movements ?? [];

    const lastPayroll = payrollsList[0];
    const lastMove = movementsList[0];

    const summary = {
      project: {
        name: project.name,
        clientName: project.clientName,
        status: project.status,
        startDate: formatDateForCell(project.startDate),
        endDate: formatDateForCell(project.endDate),
        budget: project.budgetAmount,
      },
      financial: {
        totalCost: costSummary?.totalCost ?? 0,
        payrollCost: costSummary?.payrollCost ?? 0,
        materialCost: costSummary?.materialCost ?? 0,
        subcontractCost: costSummary?.subcontractCost ?? 0,
        income: costSummary?.income ?? 0,
        profit: costSummary?.profit ?? 0,
        margin: costSummary?.marginVsBudget ?? 0,
        dineroDisponible: costSummary?.dineroDisponible ?? 0,
      },
      activity: {
        totalWorkers: workersList.length,
        totalPayrolls: payrollsList.length,
        lastPayrollDate: lastPayroll
          ? formatDateForCell(lastPayroll.weekStart)
          : '—',
      },
      movements: {
        lastMovementDate: lastMove?.date ?? '—',
        lastMovementAmount: lastMove != null ? lastMove.amount : '—',
        lastMovementConcept: lastMove?.concept ?? '—',
      },
    };

    const budgetNum = toNumber(summary.project.budget);
    const marginNum = toNumber(summary.financial.margin);
    /** Ratio para Excel % (margen respecto al presupuesto; solo presentación en hoja) */
    const marginAsRatioOfBudget =
      !Number.isNaN(budgetNum) && budgetNum > 0 && !Number.isNaN(marginNum)
        ? marginNum / budgetNum
        : null;

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Resumen', {
      pageSetup: { paperSize: 9, orientation: 'portrait' },
    });

    ws.headerFooter = {
      oddFooter:
        '&L&C' +
        'Tuvia — Software de gestión de obra' +
        '&R' +
        'tuvia.com.mx',
    };

    ws.getColumn(1).width = 30;
    ws.getColumn(2).width = 25;

    const mainTitleStyle = { bold: true, size: 16, color: { argb: 'FF111827' } } as const;
    const sectionHeaderFont = { bold: true, size: 11 } as const;
    const labelFont = { size: 11 } as const;
    const valueFont = { size: 11 } as const;
    const brandFont = { size: 9, color: BRAND_COLOR } as const;
    const projectSubtitleFont = { size: 12, color: { argb: 'FF1F2937' } } as const;
    const generatedAtFont = { size: 10, color: { argb: 'FF4B5563' } } as const;

    const logoPath = resolveTuviaLogoPath();
    if (existsSync(logoPath)) {
      try {
        const imageId = wb.addImage({
          base64: readFileSync(logoPath).toString('base64'),
          extension: 'png',
        });
        ws.addImage(imageId, {
          tl: { col: 0, row: 0 },
          ext: { width: 44, height: 44 },
        });
      } catch (e) {
        console.warn('[exportProjectSummary] No se pudo incrustar el logo', e);
      }
    }

    // Fila 1: branding (texto a la derecha; logo flota sobre A1)
    ws.getCell('B1').value = 'Generado con Tuvia';
    ws.getCell('B1').font = brandFont;
    ws.getCell('B1').alignment = { vertical: 'middle' };
    ws.getCell('B2').value = { text: BRAND_URL, hyperlink: BRAND_URL };
    ws.getCell('B2').font = { ...brandFont, underline: true };
    ws.getRow(1).height = 20;
    ws.getRow(2).height = 16;

    // Fila 3: título principal
    let row = 3;
    ws.mergeCells(`A${row}:B${row}`);
    const titleCell = ws.getCell(`A${row}`);
    titleCell.value = 'Resumen de Obra';
    titleCell.font = mainTitleStyle;
    titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
    row += 1;

    // Nombre del proyecto y fecha de generación
    ws.mergeCells(`A${row}:B${row}`);
    ws.getCell(`A${row}`).value = summary.project.name;
    ws.getCell(`A${row}`).font = projectSubtitleFont;
    row += 1;
    const generatedAt = new Date();
    const generatedAtLabel = generatedAt.toLocaleString('es-MX', {
      dateStyle: 'long',
      timeStyle: 'short',
    });
    ws.mergeCells(`A${row}:B${row}`);
    ws.getCell(`A${row}`).value = `Generado: ${generatedAtLabel}`;
    ws.getCell(`A${row}`).font = generatedAtFont;
    row += 1;

    // Separación antes de las secciones de datos
    row += 1;

    const addSection = (title: string, isFirst: boolean) => {
      if (!isFirst) {
        row += 1; // separación entre secciones
      }
      const cA = ws.getCell(`A${row}`);
      const cB = ws.getCell(`B${row}`);
      cA.value = title;
      cA.font = sectionHeaderFont;
      cA.fill = HEADER_FILL;
      cA.alignment = { vertical: 'middle' };
      cB.fill = HEADER_FILL;
      row += 1;
    };

    const addRowLabeled = (
      label: string,
      value: string | number,
      valueOpts?: { numFmt?: string }
    ) => {
      ws.getCell(`A${row}`).value = label;
      ws.getCell(`A${row}`).font = labelFont;
      const b = ws.getCell(`B${row}`);
      b.value = value;
      b.font = valueFont;
      if (valueOpts?.numFmt) b.numFmt = valueOpts.numFmt;
      row += 1;
    };

    const addRowCurrency = (label: string, value: number) => {
      if (Number.isNaN(value)) {
        addRowLabeled(label, '—');
        return;
      }
      addRowLabeled(label, value, { numFmt: CURRENCY_FMT });
    };

    const addRowPercentOfBudget = (label: string) => {
      if (marginAsRatioOfBudget == null) {
        addRowLabeled(label, '—');
        return;
      }
      addRowLabeled(label, marginAsRatioOfBudget, { numFmt: PERCENT_FMT });
    };

    const addRowInteger = (label: string, value: number) => {
      addRowLabeled(label, value, { numFmt: '0' });
    };

    const lastMoveAmt = toNumber(summary.movements.lastMovementAmount);

    addSection('Información de obra', true);
    addRowLabeled('Nombre', summary.project.name);
    addRowLabeled('Cliente', summary.project.clientName);
    addRowLabeled('Estado', summary.project.status);
    addRowLabeled('Inicio', summary.project.startDate);
    addRowLabeled('Fin', summary.project.endDate);
    addRowCurrency('Presupuesto', budgetNum);

    addSection('Finanzas', false);
    addRowCurrency('Costo total', toNumber(summary.financial.totalCost));
    addRowCurrency('Nómina (costo)', toNumber(summary.financial.payrollCost));
    addRowCurrency('Materiales', toNumber(summary.financial.materialCost));
    addRowCurrency('Subcontratos', toNumber(summary.financial.subcontractCost));
    addRowCurrency('Ingresos (ledger)', toNumber(summary.financial.income));
    addRowCurrency('Utilidad', toNumber(summary.financial.profit));
    addRowPercentOfBudget('Margen vs presupuesto (%)');
    addRowCurrency('Dinero disponible', toNumber(summary.financial.dineroDisponible));

    addSection('Actividad', false);
    addRowInteger('Trabajadores asignados', summary.activity.totalWorkers);
    addRowInteger('Nóminas (total)', summary.activity.totalPayrolls);
    addRowLabeled('Última nómina (inicio de semana)', summary.activity.lastPayrollDate);

    addSection('Último movimiento', false);
    addRowLabeled('Fecha', summary.movements.lastMovementDate);
    if (lastMove == null) {
      addRowLabeled('Monto', '—');
    } else if (Number.isNaN(lastMoveAmt)) {
      addRowLabeled('Monto', String(summary.movements.lastMovementAmount));
    } else {
      addRowCurrency('Monto', lastMoveAmt);
    }
    addRowLabeled('Concepto', String(summary.movements.lastMovementConcept));

    const raw = await wb.xlsx.writeBuffer();
    const buffer = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    const downloadFileName = `resumen-${sanitizeProjectNameForExportFilename(project.name)}-tuvia.xlsx`;
    res.setHeader('Content-Disposition', `attachment; filename="${downloadFileName}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  } catch (error) {
    console.error('[exportProjectSummary]', error);
    res.status(500).json({
      error: 'Error al exportar resumen',
      message: getReadableErrorMessage(error),
    });
  }
}
