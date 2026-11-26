import type { UpdatePayrollItemInput } from './payroll.service';

export type PayrollItemsValidationResult =
  | {
      ok: true;
      items: UpdatePayrollItemInput[];
      overrideWorkerData: boolean;
      hasLegalFields: boolean;
    }
  | {
      ok: false;
      message: string;
    };

type RawPayrollItem = {
  payrollItemId?: unknown;
  workerId?: unknown;
  daysWorked?: unknown;
  bonus?: unknown;
  discount?: unknown;
  infonavit?: unknown;
  imss?: unknown;
  notes?: unknown;
  rfc?: unknown;
  curp?: unknown;
  nss?: unknown;
};

const MAX_ITEMS_PER_REQUEST = 250;
const MONEY_FIELDS = ['bonus', 'discount', 'infonavit', 'imss'] as const;
const LEGAL_FIELDS = ['rfc', 'curp', 'nss'] as const;

function optionalTrimmedString(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

function parseOptionalFiniteNumber(value: unknown, field: string): number | string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw new Error(`${field} debe ser numerico.`);
  }

  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`${field} debe ser un numero valido.`);
  }
  if (parsed < 0) {
    throw new Error(`${field} no puede ser negativo.`);
  }

  return typeof value === 'string' ? value.trim() : parsed;
}

function parseDaysWorked(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error('daysWorked debe ser un numero valido.');
  }
  if (!Number.isInteger(parsed)) {
    throw new Error('daysWorked debe ser un numero entero.');
  }
  if (parsed < 0 || parsed > 7) {
    throw new Error('daysWorked debe estar entre 0 y 7.');
  }
  return parsed;
}

export function validatePayrollItemsPayload(body: unknown): PayrollItemsValidationResult {
  const payload = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const rawItems = payload.items;

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return {
      ok: false,
      message: 'items is required and must be a non-empty array',
    };
  }

  if (rawItems.length > MAX_ITEMS_PER_REQUEST) {
    return {
      ok: false,
      message: `No se pueden actualizar mas de ${MAX_ITEMS_PER_REQUEST} items por solicitud.`,
    };
  }

  const items: UpdatePayrollItemInput[] = [];
  let hasLegalFields = false;

  try {
    for (const raw of rawItems as RawPayrollItem[]) {
      if (!raw || typeof raw !== 'object') {
        return { ok: false, message: 'Cada item debe ser un objeto valido.' };
      }

      const payrollItemId = optionalTrimmedString(raw.payrollItemId);
      const workerId = optionalTrimmedString(raw.workerId);

      if (!payrollItemId && !workerId) {
        return {
          ok: false,
          message: 'Cada item debe incluir al menos un payrollItemId o workerId valido',
        };
      }

      const item: UpdatePayrollItemInput = {};
      if (payrollItemId) item.payrollItemId = payrollItemId;
      if (workerId) item.workerId = workerId;

      const daysWorked = parseDaysWorked(raw.daysWorked);
      if (daysWorked !== undefined) item.daysWorked = daysWorked;

      for (const field of MONEY_FIELDS) {
        const parsed = parseOptionalFiniteNumber(raw[field], field);
        if (parsed !== undefined) item[field] = parsed;
      }

      if (raw.notes !== undefined) {
        if (raw.notes !== null && typeof raw.notes !== 'string') {
          return { ok: false, message: 'notes debe ser string o null cuando se envia' };
        }
        item.notes = raw.notes;
      }

      for (const field of LEGAL_FIELDS) {
        if (raw[field] !== undefined) {
          if (typeof raw[field] !== 'string') {
            return { ok: false, message: `${field} debe ser string cuando se envia.` };
          }
          item[field] = raw[field];
          hasLegalFields = true;
        }
      }

      items.push(item);
    }
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Payload de items invalido.',
    };
  }

  return {
    ok: true,
    items,
    overrideWorkerData: payload.overrideWorkerData === true,
    hasLegalFields,
  };
}
