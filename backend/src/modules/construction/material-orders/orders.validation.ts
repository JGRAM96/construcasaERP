import type { CreateOrderItemInput } from './orders.service';

export type CreateOrderValidationResult =
  | {
      ok: true;
      items: CreateOrderItemInput[];
      notes?: string;
    }
  | { ok: false; message: string };

export type OrderStatusValidationResult =
  | {
      ok: true;
      status: 'pending' | 'approved' | 'purchased' | 'invoiced';
      totalAmount?: number | string;
      invoiceFile?: string;
      invoiceUrl?: string;
      invoiceBase64?: string;
      supplierId: string | null | undefined;
    }
  | { ok: false; message: string };

const VALID_STATUSES = ['pending', 'approved', 'purchased', 'invoiced'] as const;
const MAX_ORDER_ITEMS = 100;
const MAX_TEXT = 500;
const MAX_NOTES = 4000;
const MAX_INVOICE_BASE64_CHARS = 14 * 1024 * 1024;

function asObject(raw: unknown): Record<string, unknown> | null {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : null;
}

function trimOptionalString(value: unknown, field: string, max = MAX_TEXT): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    throw new Error(`${field} debe ser texto.`);
  }
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > max) {
    throw new Error(`${field} no puede superar ${max} caracteres.`);
  }
  return trimmed;
}

function parsePositiveNumber(value: unknown, field: string): number {
  if (value === undefined || value === null || value === '') {
    throw new Error(`${field} es requerido.`);
  }
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw new Error(`${field} debe ser numerico.`);
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${field} debe ser mayor que 0.`);
  }
  return parsed;
}

export function validateCreateOrderPayload(rawBody: unknown): CreateOrderValidationResult {
  const body = asObject(rawBody);
  if (!body) return { ok: false, message: 'Payload invalido.' };

  const rawItems = body.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, message: 'At least one item is required' };
  }
  if (rawItems.length > MAX_ORDER_ITEMS) {
    return { ok: false, message: `No se pueden enviar mas de ${MAX_ORDER_ITEMS} items.` };
  }

  const items: CreateOrderItemInput[] = [];

  try {
    rawItems.forEach((raw, index) => {
      const item = asObject(raw);
      if (!item) throw new Error(`Item ${index + 1}: debe ser un objeto valido`);

      const materialName = trimOptionalString(item.materialName, `Item ${index + 1}: materialName`);
      const unit = trimOptionalString(item.unit, `Item ${index + 1}: unit`);
      if (!materialName) throw new Error(`Item ${index + 1}: materialName is required`);
      if (!unit) throw new Error(`Item ${index + 1}: unit is required`);

      const quantity = parsePositiveNumber(item.quantity, `Item ${index + 1}: quantity`);
      const note = trimOptionalString(item.note, `Item ${index + 1}: note`, MAX_NOTES);
      items.push({ materialName, unit, quantity, ...(note ? { note } : {}) });
    });

    const notes = trimOptionalString(body.notes, 'notes', MAX_NOTES);
    return { ok: true, items, ...(notes ? { notes } : {}) };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Payload de pedido invalido.',
    };
  }
}

export function validateOrderStatusPayload(rawBody: unknown): OrderStatusValidationResult {
  const body = asObject(rawBody);
  if (!body) return { ok: false, message: 'Payload invalido.' };

  const status = typeof body.status === 'string' ? body.status.trim() : '';
  if (!VALID_STATUSES.includes(status as (typeof VALID_STATUSES)[number])) {
    return { ok: false, message: `status must be one of: ${VALID_STATUSES.join(', ')}` };
  }

  try {
    const out: Extract<OrderStatusValidationResult, { ok: true }> = {
      ok: true,
      status: status as Extract<OrderStatusValidationResult, { ok: true }>['status'],
      supplierId: undefined,
    };

    if (status === 'purchased') {
      parsePositiveNumber(body.totalAmount, 'totalAmount');
      out.totalAmount = body.totalAmount as number | string; // sin convertir: el servicio usa Decimal
      out.invoiceFile = trimOptionalString(body.invoiceFile, 'invoiceFile', MAX_NOTES);
      out.invoiceUrl = trimOptionalString(body.invoiceUrl, 'invoiceUrl', MAX_NOTES);
      const invoiceBase64 = trimOptionalString(
        body.invoiceBase64,
        'invoiceBase64',
        MAX_INVOICE_BASE64_CHARS
      );
      if (invoiceBase64) out.invoiceBase64 = invoiceBase64;

      if (Object.prototype.hasOwnProperty.call(body, 'supplierId')) {
        if (body.supplierId === null) {
          out.supplierId = null;
        } else {
          const supplierId = trimOptionalString(body.supplierId, 'supplierId', MAX_TEXT);
          out.supplierId = supplierId ?? null;
        }
      }
    }

    return out;
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Payload de estado invalido.',
    };
  }
}
