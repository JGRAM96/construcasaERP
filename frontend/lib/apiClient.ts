/**
 * Cliente API centralizado para el backend Express.
 * - La identidad la pone Cloudflare Access en cada petición (cookie); no hay tokens
 * - Adjunta X-Organization-Id cuando se proporciona
 * - Parsea JSON y maneja errores
 * - Sin conexión no se encola nada: se lanza un error y el formulario conserva lo capturado
 */

import { accessFetch, notifySessionExpired, unconfirmedSaveError } from "@/lib/accessFetch";
import {
  PLAN_UPGRADE_NEEDED_EVENT,
  PLAN_FEATURE_LOCKED_EVENT,
  isPlanLimitReachedApiError,
  isPlanFeatureLockedApiError,
  type PlanFeatureLockedEventDetail,
} from "@/lib/planUpgradeError";
import { resolveApiUrl } from "@/lib/internalMode";

const API_URL = resolveApiUrl();

export interface ApiClientOptions {
  organizationId?: string;
  /** POST que no guarda nada (p. ej. pedir una URL firmada): cambia el aviso sin conexión. */
  readOnly?: boolean;
  /** Formularios que crean dinero o pedidos: reintentar lo mismo no lo duplica. */
  idempotency?: IdempotencySlot;
}

/** Clave del envío pendiente de un formulario. Crear con `useState(createIdempotencySlot)`, una por acción. */
export interface IdempotencySlot {
  /** Misma clave mientras el contenido no cambie y no se haya confirmado el guardado. */
  keyFor(content: string): string;
  /** El servidor confirmó: el siguiente envío, aunque sea igual, es una operación nueva. */
  confirm(): void;
}

function newUuid(): string {
  // randomUUID no existe si la página se abre por http en la red local.
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

export function createIdempotencySlot(): IdempotencySlot {
  let pending: { content: string; key: string } | null = null;
  return {
    keyFor(content) {
      if (pending?.content !== content) pending = { content, key: newUuid() };
      return pending.key;
    },
    confirm() {
      pending = null;
    },
  };
}

function buildHeaders(path: string, init: RequestInit, options?: ApiClientOptions): Headers {
  const headers = new Headers(init.headers ?? {});
  if (options?.organizationId) {
    headers.set("X-Organization-Id", options.organizationId);
  }
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  if (options?.idempotency) {
    const content = [options.organizationId, init.method, path, init.body].join("\n");
    headers.set("Idempotency-Key", options.idempotency.keyFor(content));
  }
  return headers;
}

async function send(
  path: string,
  init: RequestInit,
  options?: ApiClientOptions
): Promise<Response> {
  const url = path.startsWith("http") ? path : `${API_URL}${path}`;
  const res = await accessFetch(
    url,
    { ...init, headers: buildHeaders(path, init, options) },
    { readOnly: options?.readOnly, idempotent: options?.idempotency !== undefined }
  );
  if (res.status === 401) notifySessionExpired();
  return res;
}

async function request<T>(
  path: string,
  init: RequestInit,
  options?: ApiClientOptions
): Promise<T> {
  const res = await send(path, init, options);

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const unavailable = res.status === 502 || res.status === 503 || res.status === 504;
    const explained = Boolean((errBody as { message?: string } | null)?.message);
    // Lo contestó el proxy (5xx sin nuestro mensaje): la API pudo haber guardado.
    if (options?.idempotency && res.status >= 502 && !explained) throw unconfirmedSaveError();
    const message =
      (errBody as { message?: string })?.message ||
      (errBody as { error?: string })?.error ||
      (unavailable
        ? "Sistema no disponible. No se pudo completar; vuelve a intentarlo."
        : `Error ${res.status}`);
    const err = new Error(message) as Error & {
      status?: number;
      body?: unknown;
    };
    err.status = res.status;
    err.body = errBody;
    if (typeof window !== "undefined") {
      if (isPlanLimitReachedApiError(err)) {
        window.dispatchEvent(new CustomEvent(PLAN_UPGRADE_NEEDED_EVENT));
      } else if (isPlanFeatureLockedApiError(err)) {
        const b = errBody as { message?: string };
        const detail: PlanFeatureLockedEventDetail = {
          message: b?.message,
        };
        window.dispatchEvent(
          new CustomEvent(PLAN_FEATURE_LOCKED_EVENT, { detail })
        );
      }
    }
    throw err;
  }

  let text: string;
  try {
    text = await res.text();
  } catch (err) {
    if (options?.idempotency) throw unconfirmedSaveError(); // se cortó a media respuesta
    throw err;
  }
  options?.idempotency?.confirm();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

export const apiClient = {
  get<T = unknown>(path: string, options?: ApiClientOptions): Promise<T> {
    return request<T>(path, { method: "GET" }, options);
  },

  post<T = unknown>(
    path: string,
    body?: unknown,
    options?: ApiClientOptions
  ): Promise<T> {
    return request<T>(
      path,
      {
        method: "POST",
        body: body !== undefined ? JSON.stringify(body) : undefined,
      },
      options
    );
  },

  patch<T = unknown>(
    path: string,
    body?: unknown,
    options?: ApiClientOptions
  ): Promise<T> {
    return request<T>(
      path,
      {
        method: "PATCH",
        body: body !== undefined ? JSON.stringify(body) : undefined,
      },
      options
    );
  },

  put<T = unknown>(
    path: string,
    body?: unknown,
    options?: ApiClientOptions
  ): Promise<T> {
    return request<T>(
      path,
      {
        method: "PUT",
        body: body !== undefined ? JSON.stringify(body) : undefined,
      },
      options
    );
  },

  delete<T = unknown>(path: string, options?: ApiClientOptions): Promise<T> {
    return request<T>(path, { method: "DELETE" }, options);
  },

  /** For blob/raw responses (e.g. PDF). Returns Response without JSON parsing. */
  raw(path: string, init: RequestInit, options?: ApiClientOptions): Promise<Response> {
    return send(path, init, options);
  },
};
