/**
 * Motor de cláusulas dinámico
 * Consulta cláusulas según tipo de contrato, tipo de cliente y arquetipos.
 */

import { prisma } from '../../../core/db/prisma';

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

export type ClientType = 'persona_fisica' | 'persona_moral' | null;

export type ClauseStatus = 'OBL' | 'REC' | 'COND' | 'OPC';

export interface ClauseOption {
  clauseCode: string;
  category: string;
  title: string;
  status: ClauseStatus;
  enabled: boolean;
  locked: boolean;
  resume?: string | null;
  variables: Array<{ variable: string; label: string }>;
}

const archetypeColumnMap: Record<string, string> = {
  precio_alzado: 'precioAlzado',
  administracion: 'administracion',
  remodelacion: 'remodelacion',
  obra_parcial: 'obraParcial',
  servicios_tecnicos: 'serviciosTecnicos',
};

function isLaborContractType(contractType: string): boolean {
  return contractType.startsWith('laboral_');
}

/** Normaliza type_sat del CSV para comparación */
function normalizeTypeSatForMatch(val: string | null | undefined): string | null {
  if (!val || !val.trim()) return null;
  return val.trim().toLowerCase().replace(/\s+/g, '_');
}

/**
 * Extrae variables {{variable}} de un texto usando regex /{{(.*?)}}/g
 * Busca el label en ClauseVariable (o ClauseVariableLaboral para contratos laborales)
 */
export async function extractVariables(
  text: string,
  options?: { laborContract?: boolean }
): Promise<Array<{ variable: string; label: string }>> {
  const regex = /\{\{(.*?)\}\}/g;
  const matches = [...text.matchAll(regex)];
  const uniqueVars = [...new Set(matches.map((m) => m[1].trim()).filter(Boolean))];

  if (uniqueVars.length === 0) return [];

  const useLaborTable = options?.laborContract ?? false;
  const variables = useLaborTable
    ? await prisma.clauseVariableLaboral.findMany({
        where: { variable: { in: uniqueVars } },
      })
    : await prisma.clauseVariable.findMany({
        where: { variable: { in: uniqueVars } },
      });
  const labelMap = new Map(variables.map((v: { variable: string; label: string }) => [v.variable, v.label]));

  return uniqueVars.map((variable) => ({
    variable,
    label: labelMap.get(variable) ?? variable,
  }));
}

/**
 * Obtiene las cláusulas disponibles para un tipo de contrato y tipo de cliente.
 * - Contratos de construcción: usa ContractArchetype (columnas por tipo)
 * - Contratos laborales: usa ContractArchetypeLaboral (clause_code, contract_type, status)
 * Ambos usan la tabla Clause compartida.
 */
export async function getAvailableClauses(
  contractType: ContractType,
  clientType: ClientType
): Promise<ClauseOption[]> {
  const clientTypeNorm = clientType ? normalizeTypeSatForMatch(clientType) : null;
  const isLabor = isLaborContractType(contractType);

  const clauses = await prisma.clause.findMany({
    where: {
      contractTypes: { has: contractType },
      ...(clientTypeNorm
        ? {
            OR: [{ typeSat: null }, { typeSat: clientTypeNorm }],
          }
        : {}),
    },
  });

  const results: ClauseOption[] = [];

  if (isLabor) {
    const archetypes = await prisma.contractArchetypeLaboral.findMany({
      where: {
        contractType,
        clauseCode: { in: clauses.map((c) => c.clauseCode) },
      },
    });
    const archetypeMap = new Map(
      archetypes.map((a) => [`${a.clauseCode}:${a.contractType}`, a])
    );

    for (const clause of clauses) {
      const archetype = archetypeMap.get(`${clause.clauseCode}:${contractType}`);
      const statusVal = archetype?.status?.trim();

      if (statusVal === '—' || statusVal === '-' || statusVal === '–' || !statusVal) {
        continue;
      }

      const status = statusVal as ClauseStatus;
      const enabled = status === 'OBL' || status === 'REC';
      const locked = status === 'OBL';

      const variables = await extractVariables(clause.clauseText, {
        laborContract: true,
      });

      results.push({
        clauseCode: clause.clauseCode,
        category: clause.category,
        title: clause.title,
        status,
        enabled,
        locked,
        resume: clause.resume ?? null,
        variables,
      });
    }
  } else {
    const archetypes = await prisma.contractArchetype.findMany({
      where: { clauseCode: { in: clauses.map((c) => c.clauseCode) } },
    });
    const archetypeMap = new Map(archetypes.map((a) => [a.clauseCode, a]));
    const col = archetypeColumnMap[contractType];

    for (const clause of clauses) {
      const archetype = archetypeMap.get(clause.clauseCode);
      const raw = col ? archetype?.[col as keyof typeof archetype] : null;
      const statusVal = typeof raw === 'string' ? raw.trim() : null;

      if (statusVal === '—' || statusVal === '-' || statusVal === '–' || !statusVal) {
        continue;
      }

      const status = statusVal as ClauseStatus;
      const enabled = status === 'OBL' || status === 'REC';
      const locked = status === 'OBL';

      const variables = await extractVariables(clause.clauseText);

      results.push({
        clauseCode: clause.clauseCode,
        category: clause.category,
        title: clause.title,
        status,
        enabled,
        locked,
        resume: clause.resume ?? null,
        variables,
      });
    }
  }

  results.sort((a, b) => a.clauseCode.localeCompare(b.clauseCode));
  return results;
}

export const legalEngineService = {
  getAvailableClauses,
  extractVariables,
};
