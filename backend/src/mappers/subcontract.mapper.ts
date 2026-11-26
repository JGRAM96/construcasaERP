/**
 * Subcontratos: transformaciones entre API (frontend / español) y enums de Prisma.
 */

import type { SubcontractPaymentType } from '@prisma/client';
import type { SubcontractStatus } from '../modules/construction/subcontracts/subcontracts.service';

/** Entrada típica del cliente (anticipo | avance | finiquito) → almacenamiento (partial | final). */
const PAYMENT_TYPE_FROM_API: Record<string, SubcontractPaymentType> = {
  avance: 'partial',
  anticipo: 'partial',
  finiquito: 'final',
};

/**
 * Mapea el tipo de pago enviado por la API (español / alias) al enum de BD.
 * @returns enum Prisma o `null` si no es reconocido.
 */
export function mapSubcontractPaymentTypeFromApi(
  input: string
): SubcontractPaymentType | null {
  const key = input.trim().toLowerCase();
  return PAYMENT_TYPE_FROM_API[key] ?? null;
}

/**
 * Alias orientado a dominio (mismo criterio que `mapSubcontractPaymentTypeFromApi`).
 * @returns `undefined` si el valor no es válido (útil en cadenas opcionales).
 */
export function mapPaymentType(input: string): SubcontractPaymentType | undefined {
  return mapSubcontractPaymentTypeFromApi(input) ?? undefined;
}

/** Valores de enum en BD → etiqueta legible (PDF, listas). */
const PAYMENT_TYPE_LABEL_DB: Record<SubcontractPaymentType, string> = {
  partial: 'Anticipo / avance',
  final: 'Finiquito',
};

/** Variantes que a veces llegan por API aunque lo canónico sea el enum de BD. */
const PAYMENT_TYPE_LABEL_ALIASES: Record<string, string> = {
  anticipo: 'Anticipo',
  avance: 'Avance',
  finiquito: 'Finiquito',
  partial: PAYMENT_TYPE_LABEL_DB.partial,
  final: PAYMENT_TYPE_LABEL_DB.final,
};

/**
 * Etiqueta en español para recibos / UI a partir del tipo (BD o alias).
 */
export function subcontractPaymentTypeToLabel(
  type: SubcontractPaymentType | string
): string {
  if (type === 'partial' || type === 'final') {
    return PAYMENT_TYPE_LABEL_DB[type];
  }
  return PAYMENT_TYPE_LABEL_ALIASES[type] ?? String(type);
}

/**
 * Sugerencia de valor “de API” estable para respuestas JSON (opcional).
 * `partial` se expone como `avance` por convención con el frontend.
 */
export function mapSubcontractPaymentTypeDbToApiAlias(
  db: SubcontractPaymentType
): 'anticipo' | 'avance' | 'finiquito' {
  if (db === 'final') return 'finiquito';
  return 'avance';
}

const SUBCONTRACT_STATUS_VALUES: SubcontractStatus[] = [
  'active',
  'completed',
  'cancelled',
];

export function isSubcontractStatus(value: string): value is SubcontractStatus {
  return (SUBCONTRACT_STATUS_VALUES as readonly string[]).includes(value);
}
