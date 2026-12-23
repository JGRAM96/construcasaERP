import { Decimal } from '@prisma/client/runtime/library';

/**
 * Monto capturado -> Decimal al centavo, sin pasar por aritmética de punto flotante.
 * `null` si no es un número simple >= 0 (p. ej. "1,000", "abc", negativos) o no cabe en DECIMAL(15,2).
 */
export function parseMoney(value: unknown): Decimal | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  if (!/^\d{1,13}(\.\d+)?$/.test(text)) return null;
  const amount = new Decimal(text).toDecimalPlaces(2, 4); // 4 = redondeo comercial (ROUND_HALF_UP)
  return amount.lt('10000000000000') ? amount : null;
}

/** Igual que `parseMoney`, pero exige mayor que 0. */
export function parsePositiveMoney(value: unknown): Decimal | null {
  const amount = parseMoney(value);
  return amount?.gt(0) ? amount : null;
}
