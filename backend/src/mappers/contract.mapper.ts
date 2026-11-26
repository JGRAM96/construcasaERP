/**
 * Contratos: tipos de contrato válidos y campos requeridos (API ↔ motor de plantillas / BD).
 */

import type { ContractType } from '../modules/contracts/services/contractAssembler.service';

/** Lista canónica alineada con `ContractType` y plantillas. */
export const VALID_CONTRACT_TYPES: readonly ContractType[] = [
  'precio_alzado',
  'administracion',
  'remodelacion',
  'obra_parcial',
  'servicios_tecnicos',
  'laboral_indefinido',
  'laboral_capacitacion',
  'laboral_determinado',
  'laboral_prueba',
  'laboral_temporada',
  'laboral_obra',
] as const;

/** Campos requeridos por tipo (validación de body antes de generar). */
export const REQUIRED_FIELDS_BY_CONTRACT_TYPE: Record<ContractType, string[]> = {
  precio_alzado: [
    'nombre_cliente',
    'nombre_contratista',
    'direccion_obra',
    'monto_contrato',
    'anticipo',
    'porcentaje_retencion',
    'fecha_inicio',
    'fecha_termino',
  ],
  administracion: [
    'nombre_cliente',
    'nombre_contratista',
    'direccion_obra',
    'honorarios_porcentaje',
    'fecha_inicio',
    'fecha_termino',
  ],
  remodelacion: [
    'nombre_cliente',
    'nombre_contratista',
    'direccion_obra',
    'descripcion_remodelacion',
    'monto_contrato',
    'fecha_inicio',
    'fecha_termino',
  ],
  obra_parcial: ['nombre_cliente', 'nombre_contratista', 'direccion_obra'],
  servicios_tecnicos: ['nombre_cliente', 'nombre_contratista', 'direccion_obra'],
  laboral_indefinido: ['nombre_empresa', 'nombre_trabajador', 'puesto', 'salario', 'fecha_inicio'],
  laboral_capacitacion: [
    'nombre_empresa',
    'nombre_trabajador',
    'puesto',
    'fecha_inicio',
    'duracion_capacitacion',
  ],
  laboral_determinado: [
    'nombre_empresa',
    'nombre_trabajador',
    'puesto',
    'salario',
    'fecha_inicio',
    'fecha_termino',
  ],
  laboral_prueba: [
    'nombre_empresa',
    'nombre_trabajador',
    'puesto',
    'salario',
    'fecha_inicio',
    'duracion_prueba',
  ],
  laboral_temporada: [
    'nombre_empresa',
    'nombre_trabajador',
    'puesto',
    'salario',
    'fecha_inicio',
    'fecha_termino',
  ],
  laboral_obra: ['nombre_empresa', 'nombre_trabajador', 'puesto', 'salario', 'fecha_inicio'],
};

export function normalizeContractTypeInput(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidContractType(s: string): s is ContractType {
  const n = normalizeContractTypeInput(s);
  return (VALID_CONTRACT_TYPES as readonly string[]).includes(n);
}

export function parseContractTypeOrNull(raw: string): ContractType | null {
  const n = normalizeContractTypeInput(raw);
  return isValidContractType(n) ? n : null;
}

export function getRequiredFieldsForContractType(
  contractType: string
): string[] | undefined {
  if (!isValidContractType(contractType)) return undefined;
  return REQUIRED_FIELDS_BY_CONTRACT_TYPE[contractType];
}
