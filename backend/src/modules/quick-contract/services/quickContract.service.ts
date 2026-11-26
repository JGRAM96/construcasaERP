/**
 * Servicio de Contrato Rápido (Modo 1)
 * Sistema independiente basado en plantillas.
 * NO modifica el motor dinámico de cláusulas.
 */

import { prisma } from '../../../core/db/prisma';
import { devVerbose } from '../../../core/logging/logger';

export interface QuickContractFormField {
  field: string;
  label: string;
  type: string;
  required: boolean;
  step: number;
  placeholder: string | null;
}

export interface AssembleResult {
  contractText: string;
}

/** Formatea la fecha: "7 de marzo de 2026" */
function formatContractDate(date: Date): string {
  const MESES_ES = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ];
  const day = date.getDate();
  const month = MESES_ES[date.getMonth()];
  const year = date.getFullYear();
  return `${day} de ${month} de ${year}`;
}

/** Convierte número a letras en español (0-999,999,999) */
function numeroALetras(n: number): string {
  const UNIDADES = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
  const DIEZ = ['diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve'];
  const DECENAS = ['', '', 'veinte', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
  const CENTENAS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

  if (n === 0) return 'cero';
  if (n < 0) return 'menos ' + numeroALetras(-n);

  let result = '';

  const millones = Math.floor(n / 1_000_000);
  if (millones > 0) {
    result += (millones === 1 ? 'un millón' : numeroALetras(millones) + ' millones') + ' ';
    n %= 1_000_000;
  }

  const miles = Math.floor(n / 1_000);
  if (miles > 0) {
    result += (miles === 1 ? 'mil' : numeroALetras(miles) + ' mil') + ' ';
    n %= 1_000;
  }

  if (n >= 100) {
    result += CENTENAS[Math.floor(n / 100)] + ' ';
    n %= 100;
  }

  if (n >= 20) {
    result += DECENAS[Math.floor(n / 10)];
    if (n % 10 > 0) result += ' y ' + UNIDADES[n % 10];
    n = 0;
  } else if (n >= 10) {
    result += DIEZ[n - 10];
    n = 0;
  }

  if (n > 0) result += UNIDADES[n];

  return result.trim();
}

/** Agrega sufijo pesos para montos */
function montoALetras(valor: number): string {
  const entero = Math.floor(valor);
  const decimales = Math.round((valor - entero) * 100);
  let str = numeroALetras(entero) + ' pesos';
  if (decimales > 0) str += ` ${String(decimales).padStart(2, '0')}/100`;
  return str;
}

/**
 * Obtiene los campos del formulario ordenados por step.
 */
export async function getQuickContractForm(): Promise<QuickContractFormField[]> {
  const fields = await prisma.quickContractFormField.findMany({
    orderBy: { step: 'asc' },
  });
  return fields.map((f) => ({
    field: f.field,
    label: f.label,
    type: f.type,
    required: f.required,
    step: f.step,
    placeholder: f.placeholder,
  }));
}

/**
 * Ensambla el contrato rápido reemplazando {{variable}} con data[variable].
 */
export async function assembleQuickContract(
  data: Record<string, string>
): Promise<AssembleResult> {
  const montoContrato = parseFloat(String(data.monto_contrato || '0').replace(/,/g, '')) || 0;
  const anticipoPct = parseFloat(String(data.anticipo_porcentaje || '0').replace(/,/g, '')) || 0;
  const plazoDias = parseInt(String(data.plazo_dias || '0'), 10) || 0;

  const anticipoMonto = (montoContrato * anticipoPct) / 100;

  let fechaTerminoStr = '';
  const fechaInicioStr = data.fecha_inicio || '';
  if (fechaInicioStr && plazoDias > 0) {
    const d = new Date(fechaInicioStr);
    d.setDate(d.getDate() + plazoDias);
    fechaTerminoStr = d.toISOString().slice(0, 10);
  }

  const enrichedData: Record<string, string> = {
    ...data,
    fecha_contrato: formatContractDate(new Date()),
    fecha_termino: fechaTerminoStr || data.fecha_termino || '',
    anticipo_monto: String(anticipoMonto.toFixed(2)),
    anticipo_monto_letras: montoALetras(anticipoMonto),
    monto_contrato_letras: montoALetras(montoContrato),
  };

  devVerbose('DATA:', data);

  const replaceVars = (text: string): string => {
    return text.replace(/\{\{(.*?)\}\}/g, (_, variable) => {
      devVerbose('VARIABLE DETECTADA:', variable);
      const key = variable.trim().toLowerCase();
      const entry = Object.entries(enrichedData).find(
        ([k]) => k.trim().toLowerCase() === key
      );
      return entry ? String(entry[1] ?? '') : '';
    });
  };

  const sections = await prisma.quickContractSection.findMany({
    orderBy: { order: 'asc' },
  });

  const clauses = await prisma.quickContractClause.findMany({
    orderBy: { order: 'asc' },
  });
  devVerbose('SECCIONES:', sections.length, sections.map((s) => s.sectionCode));
  devVerbose('CLÁUSULAS:', clauses.length, clauses.map((c) => c.clauseCode));

  // Extraer cláusula de firmas para colocarla siempre al final
  const SIGNATURE_CLAUSE_CODES = ['LAB-FIRM-001', 'LAB-FIR-001'];
  let signatureClause: any | null = null;
  const bodyClauses = clauses.filter((c) => {
    if (SIGNATURE_CLAUSE_CODES.includes(c.clauseCode)) {
      signatureClause = c;
      return false;
    }
    return true;
  });

  const clausesBySection = new Map<string, typeof bodyClauses>();
  for (const c of bodyClauses) {
    if (!clausesBySection.has(c.sectionCode)) {
      clausesBySection.set(c.sectionCode, []);
    }
    clausesBySection.get(c.sectionCode)!.push(c);
  }

  const parts: string[] = [];
  for (const section of sections) {
    parts.push(`## ${section.sectionTitle}`);
    parts.push('');

    const sectionClauses = (clausesBySection.get(section.sectionCode) ?? []).sort(
      (a, b) => a.order - b.order
    );
    for (const clause of sectionClauses) {
      devVerbose('CLÁUSULA PROCESADA:', clause.clauseCode, clause.clauseTitle);
      const content = replaceVars(clause.clauseText);
      parts.push(`### ${clause.clauseTitle}`);
      parts.push('');
      parts.push(content);
      parts.push('');
    }
  }

  // Añadir cláusula de firmas del trabajador siempre al final
  if (signatureClause) {
    parts.push(`## ${signatureClause.clauseTitle}`);
    parts.push('');
    parts.push(replaceVars(signatureClause.clauseText));
    parts.push('');
  }

  const contractText = parts.join('\n').trim();
  return { contractText };
}

export const quickContractService = {
  getQuickContractForm,
  assembleQuickContract,
};
