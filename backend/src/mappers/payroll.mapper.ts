/**
 * Nómina: normalización de fechas de semana (entrada API) y utilidades alineadas a BD.
 */

import type { PayrollStatus } from '@prisma/client';

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Valida y normaliza `weekStart` enviado por el cliente (YYYY-MM-DD).
 */
export function normalizeWeekStartInput(
  raw: string | undefined | null
): string | null {
  const s = raw?.trim();
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T12:00:00`);
  if (isNaN(d.getTime())) return null;
  return s;
}

/**
 * Parsea `weekStart` (YYYY-MM-DD) y devuelve lunes + sábado de esa semana laboral.
 * Usa T12:00:00 para evitar corrimientos UTC en medianoche.
 */
export function getPayrollWeekRange(
  weekStart: string
): { start: Date; end: Date } | null {
  const start = new Date(weekStart + 'T12:00:00');
  if (isNaN(start.getTime())) return null;
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 5); // sábado
  return { start, end };
}

/**
 * YYYY-MM-DD con componentes locales (evita corrimientos de `toISOString()`).
 */
export function formatDateToYMDLocal(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

const PAYROLL_STATUSES: PayrollStatus[] = ['draft', 'closed'];

export function isPayrollStatus(value: string): value is PayrollStatus {
  return (PAYROLL_STATUSES as readonly string[]).includes(value);
}

export function parsePayrollStatusInput(
  input: unknown
): PayrollStatus | null {
  if (typeof input !== 'string') return null;
  const s = input.trim().toLowerCase();
  if (s === 'draft' || s === 'closed') return s;
  return null;
}
