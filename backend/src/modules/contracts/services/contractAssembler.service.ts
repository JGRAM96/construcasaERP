/**
 * Contract Assembler Engine
 * Ensambla el contrato final a partir de cláusulas y datos del formulario.
 *
 * Flujo:
 * 1. Recibe contract_type y form data
 * 2. Obtiene cláusulas de la BD con Prisma
 * 3. Ordena por clause_order
 * 4. Reemplaza variables {{variable}} con valores del formulario
 * 5. Concatena todas las cláusulas en el texto final
 *
 * Ejemplo de plantilla: "El presente contrato se celebra entre {{nombre_cliente}} y {{nombre_contratista}}."
 */

import { prisma } from '../../../core/db/prisma';
import { devVerbose } from '../../../core/logging/logger';
import { getTemplateByContractType } from './template.service';
import { replaceVariables as replaceTemplateVariables } from './contractVariables.service';

export type ContractType =
  | 'precio_alzado'
  | 'administracion'
  | 'remodelacion'
  | 'obra_parcial'
  | 'servicios_tecnicos'
  | 'laboral_indefinido'
  | 'laboral_capacitacion'
  | 'laboral_determinado'
  | 'laboral_prueba'
  | 'laboral_temporada'
  | 'laboral_obra';

export interface FormData {
  nombre_cliente?: string;
  nombre_contratista?: string;
  direccion_obra?: string;
  monto_contrato?: string;
  fecha_inicio?: string;
  fecha_termino?: string;
  [key: string]: string | undefined;
}

/** Meses en español */
const MESES_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** Formatea la fecha actual: "7 de marzo de 2026" */
function formatContractDate(date: Date): string {
  const day = date.getDate();
  const month = MESES_ES[date.getMonth()];
  const year = date.getFullYear();
  return `${day} de ${month} de ${year}`;
}

/** Mapa de categorías a secciones legales con numerales romanos */
const SECTION_MAP: Record<
  string,
  { numeral: string; title: string }
> = {
  DEC: { numeral: 'I', title: 'DECLARACIONES' },
  OBJ: { numeral: 'II', title: 'OBJETO Y ALCANCE' },
  PAG: { numeral: 'III', title: 'PRECIO Y PAGOS' },
  PLA: { numeral: 'IV', title: 'PLAZOS' },
  OBL: { numeral: 'V', title: 'OBLIGACIONES DE LAS PARTES' },
  TAD: { numeral: 'VI', title: 'TRABAJOS ADICIONALES' },
  RES: { numeral: 'VII', title: 'RIESGOS Y RESPONSABILIDAD' },
  GAR: { numeral: 'VIII', title: 'GARANTÍAS' },
  PEN: { numeral: 'IX', title: 'PENALIZACIONES' },
  SYT: { numeral: 'X', title: 'SUSPENSIÓN Y TERMINACIÓN' },
  PI: { numeral: 'XI', title: 'PROPIEDAD INTELECTUAL' },
  CONF: { numeral: 'XII', title: 'CONFIDENCIALIDAD' },
  SOL: { numeral: 'XIII', title: 'SOLUCIÓN DE CONTROVERSIAS' },
  DIS: { numeral: 'XIV', title: 'DISPOSICIONES FINALES' },
  FIR: { numeral: 'XV', title: 'FIRMAS' },
};

const SECTION_ORDER = Object.keys(SECTION_MAP);

/** Extrae el prefijo de categoría (3 primeras letras) del clauseCode. Ej: DEC-001 → DEC */
function getCategoryPrefix(clauseCode: string): string {
  const match = clauseCode.match(/^([A-Za-z]{2,3})/);
  return match ? match[1].toUpperCase() : clauseCode.slice(0, 3);
}

/** Ordinales en español para numeración legal (1-20) */
const ORDINALES_ES: Record<number, string> = {
  1: 'PRIMERA',
  2: 'SEGUNDA',
  3: 'TERCERA',
  4: 'CUARTA',
  5: 'QUINTA',
  6: 'SEXTA',
  7: 'SÉPTIMA',
  8: 'OCTAVA',
  9: 'NOVENA',
  10: 'DÉCIMA',
  11: 'DÉCIMA PRIMERA',
  12: 'DÉCIMA SEGUNDA',
  13: 'DÉCIMA TERCERA',
  14: 'DÉCIMA CUARTA',
  15: 'DÉCIMA QUINTA',
  16: 'DÉCIMA SEXTA',
  17: 'DÉCIMA SÉPTIMA',
  18: 'DÉCIMA OCTAVA',
  19: 'DÉCIMA NOVENA',
  20: 'VIGÉSIMA',
};

function getOrdinalEnEspanol(n: number): string {
  return ORDINALES_ES[n] ?? String(n);
}

/** Reemplaza variables {{variable}} con formData. Campos faltantes → vacío. */
function replaceVariables(template: string, formData: FormData): string {
  const map: Record<string, string> = {};
  for (const [k, v] of Object.entries(formData)) {
    map[k] = v !== undefined && v !== null ? String(v) : '';
  }
  return replaceTemplateVariables(template, map);
}

export interface AssembleResult {
  contractText: string;
  clauseCount: number;
}

export interface AssembleOptions {
  /** Cláusulas explícitas por código. Si se provee, se ignora la plantilla. */
  selectedClauseCodes?: string[];
}

type ClauseRow = { clauseCode: string; title: string; clauseText: string };

/**
 * Ensambla el contrato completo.
 * @param contractType - Tipo de contrato (precio_alzado, administracion, remodelacion)
 * @param formData - Datos del formulario para reemplazar variables
 * @param options - Opciones: selectedClauseCodes para modo dinámico
 * @returns Texto completo del contrato y número de cláusulas usadas
 */
export async function assembleContract(
  contractType: ContractType,
  formData: FormData,
  options?: AssembleOptions
): Promise<AssembleResult> {
  // 0. Enriquecer formData con fecha_contrato (fecha actual)
  const enrichedFormData: FormData = {
    ...formData,
    fecha_contrato: formatContractDate(new Date()),
  };

  // 1. Obtener cláusulas
  devVerbose('[Pipeline] Fetching clauses');
  let clauses: ClauseRow[];

  if (options?.selectedClauseCodes && options.selectedClauseCodes.length > 0) {
    // Modo dinámico: cláusulas seleccionadas por el usuario, ordenadas por clauseCode
    const codes = [...new Set(options.selectedClauseCodes)].sort();
    const rows = await prisma.clause.findMany({
      where: { clauseCode: { in: codes } },
      select: { clauseCode: true, title: true, clauseText: true },
    });
    const orderMap = new Map(codes.map((c, i) => [c, i]));
    clauses = rows.sort((a, b) => (orderMap.get(a.clauseCode) ?? 999) - (orderMap.get(b.clauseCode) ?? 999));
  } else {
    // Modo plantilla: usar ContractTemplate
    let template = await getTemplateByContractType(contractType);
    if (!template && contractType.startsWith('laboral_')) {
      template = await getTemplateByContractType('laboral_indefinido');
    }
    if (template) {
      const rows = await prisma.clause.findMany({
        where: { clauseCode: { in: template.clauseCodes } },
        select: { clauseCode: true, title: true, clauseText: true },
      });
      const orderMap = new Map(template.clauseCodes.map((code, idx) => [code, idx]));
      clauses = rows.sort(
        (a, b) => (orderMap.get(a.clauseCode) ?? 999) - (orderMap.get(b.clauseCode) ?? 999)
      );
    } else {
      // Fallback: cláusulas por contractType en el array contractTypes
      const rows = await prisma.clause.findMany({
        where: { contractTypes: { has: contractType } },
        select: { clauseCode: true, title: true, clauseText: true },
      });
      clauses = rows.sort((a, b) => a.clauseCode.localeCompare(b.clauseCode));
    }
  }

  if (clauses.length === 0) {
    throw new Error(
      `No se encontraron cláusulas para el tipo de contrato: ${contractType}`
    );
  }

  // 2. Extraer cláusula de firmas para colocarla siempre al final
  const SIGNATURE_CLAUSE_CODES = ['LAB-FIRM-001', 'LAB-FIR-001'];
  let signatureClause: any | null = null;
  const bodyClauses = clauses.filter((clause) => {
    if (SIGNATURE_CLAUSE_CODES.includes(clause.clauseCode)) {
      signatureClause = clause;
      return false;
    }
    return true;
  });

  // 3. Agrupar cláusulas por prefijo de categoría (primeras 3 letras del clauseCode)
  const clausesByCategory = new Map<string, ClauseRow[]>();
  for (const clause of bodyClauses) {
    const prefix = getCategoryPrefix(clause.clauseCode);
    if (!clausesByCategory.has(prefix)) {
      clausesByCategory.set(prefix, []);
    }
    clausesByCategory.get(prefix)!.push(clause);
  }

  // 3. Plantilla de firmas (siempre al final del documento)
  const signatureTemplate = `Leído que fue el presente contrato y enteradas las partes de su contenido y alcance legal,
lo firman por duplicado en la ciudad de {{direccion_obra}}, el {{fecha_contrato}}.

EL CLIENTE

---

{{nombre_cliente}}

EL CONTRATISTA

---

{{nombre_contratista}}`;
  const signatureBlock = replaceVariables(signatureTemplate, enrichedFormData);

  // 4. Ensamblar secciones en orden según SECTION_MAP (FIR siempre al final)
  const sections: string[] = [];
  const knownPrefixes = new Set(SECTION_ORDER);
  const orderWithoutFir = SECTION_ORDER.filter((p) => p !== 'FIR');

  for (const prefix of orderWithoutFir) {
    const sectionInfo = SECTION_MAP[prefix];
    const categoryClauses = clausesByCategory.get(prefix) ?? [];
    if (categoryClauses.length === 0) continue;

    const header = `${sectionInfo.numeral}. ${sectionInfo.title}`;
    const parts: string[] = [];
    categoryClauses.forEach((clause, index) => {
      const filledContent = replaceVariables(clause.clauseText, enrichedFormData);
      const ordinal = getOrdinalEnEspanol(index + 1);
      const clauseTitle = `CLÁUSULA ${ordinal} – ${clause.title}`;
      parts.push(`## ${clauseTitle}\n\n${filledContent}`);
    });
    sections.push(`## ${header}\n\n${parts.join('\n\n')}`);
  }

  // 5. Secciones con categorías no definidas en SECTION_MAP
  const unknownPrefixes = [...clausesByCategory.keys()].filter(
    (p) => !knownPrefixes.has(p)
  );
  if (unknownPrefixes.length > 0) {
    const unknownClauses = unknownPrefixes.flatMap((p) =>
      clausesByCategory.get(p) ?? []
    );
    const parts = unknownClauses.map((clause, index) => {
      const filledContent = replaceVariables(clause.clauseText, enrichedFormData);
      const ordinal = getOrdinalEnEspanol(index + 1);
      const clauseTitle = `CLÁUSULA ${ordinal} – ${clause.title}`;
      return `## ${clauseTitle}\n\n${filledContent}`;
    });
    sections.push(`## OTRAS DISPOSICIONES\n\n${parts.join('\n\n')}`);
  }

  // 6. Sección FIRMAS (siempre al final, con bloques de firma)
  const firInfo = SECTION_MAP['FIR'];
  const firClauses = clausesByCategory.get('FIR') ?? [];
  const firParts: string[] = [];
  firClauses.forEach((clause, index) => {
    const filledContent = replaceVariables(clause.clauseText, enrichedFormData);
    const ordinal = getOrdinalEnEspanol(index + 1);
    const clauseTitle = `CLÁUSULA ${ordinal} – ${clause.title}`;
    firParts.push(`## ${clauseTitle}\n\n${filledContent}`);
  });
  firParts.push(signatureBlock);
  sections.push(`## ${firInfo.numeral}. ${firInfo.title}\n\n${firParts.join('\n\n')}`);

  let contractText = sections.join('\n\n');

  // 7. Añadir cláusula de firmas del trabajador siempre al final (LAB-FIRM-001 / LAB-FIR-001)
  if (signatureClause) {
    const filledContent = replaceVariables(signatureClause.clauseText, enrichedFormData);
    contractText += '\n\n' + `## ${signatureClause.title}\n\n${filledContent}`;
  }

  return { contractText, clauseCount: clauses.length };
}

/** Servicio de ensamblado de contratos */
export const contractAssemblerService = {
  assembleContract,
};
