/**
 * Resolución de URLs de Supabase Storage a enlaces firmados (con reintentos).
 * Requiere sesión: POST /storage/signed-url
 */

import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";

export function isProbablySupabaseStoragePublicUrl(url: string): boolean {
  return typeof url === "string" && /\/storage\/v1\/object\/public\//.test(url);
}

/**
 * Obtiene URL de visualización: firma Storage público; si no aplica, devuelve la original.
 */
export async function resolveStorageDisplayUrl(
  originalUrl: string,
  deps: { getSignedUrl: (u: string) => Promise<string> },
  options?: { maxRetries?: number }
): Promise<string> {
  if (!isProbablySupabaseStoragePublicUrl(originalUrl)) {
    return originalUrl;
  }
  const retries = options?.maxRetries ?? 3;
  let lastError: unknown;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await deps.getSignedUrl(originalUrl);
    } catch (e) {
      lastError = e;
      if (attempt < retries - 1) {
        await new Promise((r) => setTimeout(r, 250 * 2 ** attempt));
      }
    }
  }
  console.error(
    "[storagePdfUrl] Fallo al obtener URL firmada tras reintentos; se usa URL original",
    lastError
  );
  return originalUrl;
}

/**
 * Abre PDF u objeto en nueva pestaña usando URL firmada cuando es Storage Supabase.
 */
export async function openStoragePdfInNewTab(
  href: string | null | undefined,
  organizationId: string | null | undefined,
  options?: { maxRetries?: number }
): Promise<void> {
  if (!href) return;
  const url = await resolveStorageDisplayUrl(
    href,
    {
      getSignedUrl: async (u) => {
        const data = await apiClient.post<{ signedUrl: string }>(
          "/storage/signed-url",
          { url: u },
          getApiOptions(organizationId ?? undefined)
        );
        return data.signedUrl;
      },
    },
    options
  );
  window.open(url, "_blank", "noopener,noreferrer");
}
