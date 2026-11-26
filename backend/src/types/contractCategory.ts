/**
 * Contract categories for SaaS plan permissions
 */

export enum ContractCategory {
  QUICK = 'quick',
  LABORAL = 'laboral',
  OBRA = 'obra',
  AVANZADO = 'avanzado',
}

const OBRA_TYPES = new Set([
  'precio_alzado',
  'administracion',
  'remodelacion',
  'obra_parcial',
  'servicios_tecnicos',
]);

const LABORAL_TYPES = new Set([
  'laboral_indefinido',
  'laboral_capacitacion',
  'laboral_determinado',
  'laboral_prueba',
  'laboral_temporada',
  'laboral_obra',
]);

/**
 * Derives contract category from contract_type and request context.
 * selected_clause_codes = avanzado (advanced builder).
 */
export function getContractCategory(
  contractType: string,
  hasSelectedClauseCodes?: boolean
): ContractCategory {
  if (hasSelectedClauseCodes) {
    return ContractCategory.AVANZADO;
  }
  if (contractType === 'quick_contract') {
    return ContractCategory.QUICK;
  }
  if (LABORAL_TYPES.has(contractType)) {
    return ContractCategory.LABORAL;
  }
  if (OBRA_TYPES.has(contractType)) {
    return ContractCategory.OBRA;
  }
  return ContractCategory.OBRA;
}
