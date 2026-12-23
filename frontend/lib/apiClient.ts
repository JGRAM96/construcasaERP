/**
 * Cliente API centralizado para el backend Express.
 * - La identidad la pone Cloudflare Access en cada petición (cookie); no hay tokens
 * - Adjunta X-Organization-Id cuando se proporciona
 * - Parsea JSON y maneja errores
 * - Sin conexión no se encola nada: se lanza un error y el formulario conserva lo capturado
 */

import { accessFetch, notifySessionExpired } from "@/lib/accessFetch";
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
}

function buildHeaders(init: RequestInit, options?: ApiClientOptions): Headers {
  const headers = new Headers(init.headers ?? {});
  if (options?.organizationId) {
    headers.set("X-Organization-Id", options.organizationId);
  }
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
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
    { ...init, headers: buildHeaders(init, options) },
    { readOnly: options?.readOnly }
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

  const text = await res.text();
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
