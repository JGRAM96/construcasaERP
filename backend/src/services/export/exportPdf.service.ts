/**
 * Genera un PDF de resumen de datos de organización (proyectos, trabajadores, nómina, contratos).
 * Usa PDFKit para un informe listo para negocio sin depender del navegador.
 */

import PDFDocument from 'pdfkit';
import { buildOrganizationExport } from '../../modules/organizations/services/organizationExportDelete.service';

function fmtMoney(v: unknown): string {
  if (v == null) return '—';
  if (typeof v === 'object' && v !== null && 'toString' in v) {
    return (v as { toString: () => string }).toString();
  }
  return String(v);
}

function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return '—';
  const dt = d instanceof Date ? d : new Date(d);
  return Number.isNaN(dt.getTime())
    ? '—'
    : dt.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1)}…`;
}

function safeFilenamePart(name: string): string {
  return name
    .replace(/[^\w\s-áéíóúñÁÉÍÓÚÑ]/gi, '')
    .replace(/\s+/g, '-')
    .slice(0, 48);
}

export type OrganizationPdfResult = {
  buffer: Buffer;
  filename: string;
};

/**
 * Construye el buffer PDF y un nombre de archivo sugerido.
 * @returns null si la organización no existe.
 */
export async function generateOrganizationPdfBuffer(
  organizationId: string
): Promise<OrganizationPdfResult | null> {
  const payload = await buildOrganizationExport(organizationId);
  if (!payload) return null;

  const orgName = payload.organization.name || 'Organización';
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `informe-organizacion-${safeFilenamePart(orgName)}-${dateStr}.pdf`;

  const projectById = new Map(payload.projects.map((p) => [p.id, p]));
  const workerById = new Map(payload.workers.map((w) => [w.id, w]));

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).font('Helvetica-Bold').text('Informe de organización', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(14).text(orgName, { align: 'center' });
    doc.moveDown(0.3);
    doc
      .fontSize(10)
      .font('Helvetica')
      .text(
        `Fecha del informe: ${new Date().toLocaleString('es-MX', {
          dateStyle: 'long',
          timeStyle: 'short',
        })}`,
        { align: 'right' }
      );
    doc.moveDown(1.5);

    const writeSectionTitle = (title: string) => {
      doc.moveDown(0.8);
      doc.fontSize(12).font('Helvetica-Bold').text(title);
      doc.moveDown(0.4);
    };

    // —— Projects ——
    writeSectionTitle('Proyectos');
    doc.font('Helvetica').fontSize(9);
    if (payload.projects.length === 0) {
      doc.text('Sin proyectos registrados.');
    } else {
      for (const p of payload.projects) {
        doc.text(
          `• ${truncate(p.name, 80)} — Cliente: ${truncate(p.clientName, 40)} — Estado: ${p.status} — Presupuesto: ${fmtMoney(p.budgetAmount)}`
        );
        if (p.location) {
          doc.text(`  Ubicación: ${truncate(p.location, 120)}`, { indent: 10 });
        }
      }
    }

    // —— Workers ——
    writeSectionTitle('Trabajadores');
    doc.fontSize(9);
    if (payload.workers.length === 0) {
      doc.text('Sin trabajadores registrados.');
    } else {
      for (const w of payload.workers) {
        doc.text(
          `• ${truncate(w.name, 60)} — ${truncate(w.position, 40)} — Salario semanal: ${fmtMoney(w.weeklySalary)} — ${w.active ? 'Activo' : 'Inactivo'}`
        );
      }
    }

    // —— Payroll ——
    writeSectionTitle('Nómina');
    doc.fontSize(9);
    if (payload.payrolls.length === 0) {
      doc.text('Sin registros de nómina.');
    } else {
      const sorted = [...payload.payrolls].sort((a, b) => {
        const ta = new Date(a.weekStart).getTime();
        const tb = new Date(b.weekStart).getTime();
        return tb - ta;
      });
      const maxRows = 200;
      for (const pr of sorted.slice(0, maxRows)) {
        const proj = projectById.get(pr.projectId);
        const pname = proj?.name ?? pr.projectId;
        doc.text(
          `• ${truncate(pname, 50)} — ${fmtDate(pr.weekStart)} a ${fmtDate(pr.weekEnd)} — ${pr.status} — Total: ${fmtMoney(pr.totalAmount)} (${pr.items.length} ítems)`
        );
      }
      if (payload.payrolls.length > maxRows) {
        doc.text(`… y ${payload.payrolls.length - maxRows} nóminas más (no listadas en este informe).`);
      }
    }

    // —— Contracts ——
    writeSectionTitle('Contratos');
    doc.fontSize(9);
    if (payload.contracts.length === 0) {
      doc.text('Sin contratos registrados.');
    } else {
      const maxC = 150;
      for (const c of payload.contracts.slice(0, maxC)) {
        const wlabel = c.workerId
          ? `Trabajador: ${workerById.get(c.workerId)?.name ?? truncate(c.workerId, 12)}`
          : '';
        const plabel = c.projectId
          ? `Proyecto: ${projectById.get(c.projectId)?.name ?? truncate(c.projectId, 12)}`
          : '';
        const extra = [wlabel, plabel].filter(Boolean).join(' — ');
        doc.text(
          `• ${c.contractId} — ${truncate(c.contractType, 40)} — ${fmtDate(c.createdAt)}${extra ? ` — ${extra}` : ''}`
        );
      }
      if (payload.contracts.length > maxC) {
        doc.text(`… y ${payload.contracts.length - maxC} contratos más (no listados en este informe).`);
      }
    }

    doc.moveDown(1);
    doc
      .fontSize(8)
      .fillColor('#666666')
      .font('Helvetica')
      .text(
        `Referencia de exportación: ${payload.exportedAt} · Plan: ${payload.organization.planType ?? '—'}`,
        { align: 'center' }
      );

    doc.end();
  });

  return { buffer, filename };
}
