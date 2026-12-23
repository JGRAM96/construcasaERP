/**
 * Archivos guardados (`/files/...`): nunca se abren directo; se pide antes un enlace firmado
 * a `POST /storage/signed-url`.
 */

import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { SessionExpiredError } from "@/lib/accessFetch";

export function isStoredFileUrl(url: string): boolean {
  return url.startsWith("/files/");
}

export async function getSignedFileUrl(
  url: string,
  organizationId: string | null | undefined
): Promise<string> {
  const data = await apiClient.post<{ signedUrl: string }>(
    "/storage/signed-url",
    { url },
    { ...getApiOptions(organizationId), readOnly: true }
  );
  return data.signedUrl;
}

/**
 * Abre la pestaña dentro del clic (en iPhone se bloquea si se abre después de un `await`)
 * y la llena cuando llega la URL.
 */
export function openPendingTab() {
  const tab = window.open("", "_blank");
  if (tab) tab.opener = null;
  return {
    blocked: !tab,
    show(url: string) {
      if (tab) tab.location.replace(url);
      else window.location.assign(url);
    },
    close() {
      tab?.close();
    },
  };
}

/**
 * Abre un archivo guardado en pestaña nueva. Debe llamarse directamente desde el clic.
 * `automatic`: apertura que no viene de un clic; si el navegador la bloquea, no hace nada.
 */
export async function openStoragePdfInNewTab(
  href: string | null | undefined,
  organizationId: string | null | undefined,
  options?: { automatic?: boolean }
): Promise<void> {
  if (!href) return;
  const tab = openPendingTab();
  if (tab.blocked && options?.automatic) return;
  try {
    tab.show(isStoredFileUrl(href) ? await getSignedFileUrl(href, organizationId) : href);
  } catch (err) {
    tab.close();
    console.error("[storagePdfUrl]", err);
    if (!(err instanceof SessionExpiredError)) {
      window.alert(err instanceof Error ? err.message : "No se pudo abrir el archivo");
    }
  }
}
