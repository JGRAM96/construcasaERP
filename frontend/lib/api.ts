/**
 * Cliente API para el backend Express.
 * Usa NEXT_PUBLIC_API_URL en producción (ej: https://tuvia-api.onrender.com).
 */

import { createClient } from "@/lib/supabaseClient";
import { resolveApiUrl } from "@/lib/internalMode";

export const API_URL = resolveApiUrl();

async function getAuthHeaders(init?: RequestInit): Promise<HeadersInit> {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const headers = new Headers(init?.headers ?? {});

  if (session?.access_token) {
    headers.set("Authorization", `Bearer ${session.access_token}`);
  }
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return headers;
}

export async function apiFetch(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  const url = path.startsWith("http") ? path : `${API_URL}${path}`;
  const headers = await getAuthHeaders(options);

  const res = await fetch(url, {
    ...options,
    headers,
  });

  return res;
}
