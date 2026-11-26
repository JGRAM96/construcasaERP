/**
 * Clause Service - Biblioteca de cláusulas
 * Obtiene cláusulas de la base de datos filtradas por tipo de contrato
 */

import { prisma } from '../../../core/db/prisma';

export type ContractType =
  | 'precio_alzado'
  | 'administracion'
  | 'remodelacion'
  | 'obra_parcial'
  | 'servicios_tecnicos'
  | 'laboral_indefinido'
  | 'laboral_capacitacion';

export interface ClauseRecord {
  id: string;
  clauseCode: string;
  category: string;
  title: string;
  clauseText: string;
}

/**
 * Obtiene todas las cláusulas para un tipo de contrato, ordenadas por clauseCode
 */
export async function getClausesByContractType(
  contractType: ContractType
): Promise<ClauseRecord[]> {
  const clauses = await prisma.clause.findMany({
    where: { contractTypes: { has: contractType } },
  });
  clauses.sort((a, b) => a.clauseCode.localeCompare(b.clauseCode));

  return clauses.map((c) => ({
    id: c.id,
    clauseCode: c.clauseCode,
    category: c.category,
    title: c.title,
    clauseText: c.clauseText,
  }));
}

/**
 * Verifica si existen cláusulas para un tipo de contrato
 */
export async function hasClausesForType(
  contractType: ContractType
): Promise<boolean> {
  const count = await prisma.clause.count({
    where: { contractTypes: { has: contractType } },
  });
  return count > 0;
}
