/**
 * Cliente API centralizado para el backend Express.
 * - Adjunta automáticamente Authorization Bearer (Supabase)
 * - Adjunta X-Organization-Id cuando se proporciona
 * - Parsea JSON y maneja errores
 * - Encola POST/PUT cuando no hay red (offline queue)
 */

import { createClient } from "@/lib/supabaseClient";
import { enqueue } from "@/lib/offlineQueue";
import {
  PLAN_UPGRADE_NEEDED_EVENT,
  PLAN_FEATURE_LOCKED_EVENT,
  isPlanLimitReachedApiError,
  isPlanFeatureLockedApiError,
  type PlanFeatureLockedEventDetail,
} from "@/lib/planUpgradeError";
import { resolveDemoApi } from "@/demo-data/demoApiHandlers";
import { resolveApiUrl } from "@/lib/internalMode";

const API_URL = resolveApiUrl();

function isDemoClient(): boolean {
  return (
    typeof window !== "undefined" && window.location.pathname.startsWith("/demo")
  );
}

export interface ApiClientOptions {
  organizationId?: string;
}

function headersToRecord(h: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  h.forEach((v, k) => { out[k] = v; });
  return out;
}

function isNetworkError(err: unknown): boolean {
  if (err instanceof TypeError && err.message?.includes("fetch")) return true;
  if (err instanceof Error && (err.message.includes("network") || err.message.includes("Failed to fetch"))) return true;
  return false;
}

async function request<T>(
  path: string,
  init: RequestInit,
  options?: ApiClientOptions
): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();

  if (isDemoClient()) {
    let parsedBody: unknown;
    if (init.body != null && typeof init.body === "string") {
      try {
        parsedBody = JSON.parse(init.body);
      } catch {
        parsedBody = init.body;
      }
    }
    const url = path.startsWith("http") ? path : `${API_URL}${path}`;
    const pathOnly = url.startsWith(API_URL) ? url.slice(API_URL.length) : path;
    return resolveDemoApi(pathOnly, method, parsedBody) as Promise<T>;
  }

  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const headers = new Headers(init.headers ?? {});
  if (session?.access_token) {
    headers.set("Authorization", `Bearer ${session.access_token}`);
  }
  if (options?.organizationId) {
    headers.set("X-Organization-Id", options.organizationId);
  }
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  const url = path.startsWith("http") ? path : `${API_URL}${path}`;
  try {
    const res = await fetch(url, { ...init, headers });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const message =
        (errBody as { message?: string })?.message ||
        (errBody as { error?: string })?.error ||
        `Error ${res.status}`;
      const err = new Error(message) as Error & {
        status?: number;
        body?: unknown;
      };
      err.status = res.status;
      err.body = errBody;
      if (typeof window !== "undefined" && !isDemoClient()) {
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
  } catch (err) {
    const method = (init.method ?? "GET").toUpperCase();
    if ((method === "POST" || method === "PUT" || method === "PATCH") && isNetworkError(err)) {
      await enqueue({
        method,
        url: path.startsWith("http") ? path : `${API_URL}${path}`,
        body: typeof init.body === "string" ? init.body : undefined,
        headers: headersToRecord(headers),
      });
      if (typeof init.body === "string") {
        try {
          const parsed = JSON.parse(init.body) as Record<string, unknown>;
          if (parsed && "records" in parsed) return { ...parsed, _queued: true } as T;
        } catch {
          // ignore
        }
      }
      return { _queued: true, message: "Guardado para sincronizar cuando haya conexión" } as T;
    }
    throw err;
  }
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
  async raw(
    path: string,
    init: RequestInit,
    options?: ApiClientOptions
  ): Promise<Response> {
    if (isDemoClient()) {
      const pdfHeader = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a]);
      return new Response(pdfHeader.buffer, {
        status: 200,
        headers: { "Content-Type": "application/pdf" },
      });
    }
    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const headers = new Headers(init.headers ?? {});
    if (session?.access_token) {
      headers.set("Authorization", `Bearer ${session.access_token}`);
    }
    if (options?.organizationId) {
      headers.set("X-Organization-Id", options.organizationId);
    }
    if (!headers.has("Content-Type") && init.body) {
      headers.set("Content-Type", "application/json");
    }

    const url = path.startsWith("http") ? path : `${API_URL}${path}`;
    return fetch(url, { ...init, headers });
  },
};
