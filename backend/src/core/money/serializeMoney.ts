import type { Decimal } from '@prisma/client/runtime/library';

/**
 * Convierte valores monetarios de Prisma (Decimal) a número para respuestas JSON.
 * El frontend no debe recibir instancias Decimal.
 */
export function serializeMoney(value: Decimal | number | null | undefined): number {
  return value ? Number(value) : 0;
}
