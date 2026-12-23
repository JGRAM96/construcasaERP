/**
 * `fetch` para llamadas del navegador detrás de Cloudflare Access.
 * La identidad viaja sola (cookie de Access); aquí solo se distinguen:
 * - sesión vencida: Access contesta con una redirección a otro dominio (`opaqueredirect`);
 * - sin conexión: `fetch` rechaza. No se encola ni se reintenta nada.
 */

export const SESSION_EXPIRED_EVENT = "tuvia:session-expired";
export const SESSION_OK_EVENT = "tuvia:session-ok";
export const OFFLINE_SAVE_EVENT = "tuvia:offline-save";

export const OFFLINE_SAVE_MESSAGE = "Sin conexión. No se guardó; vuelve a intentarlo.";
export const OFFLINE_READ_MESSAGE = "Sin conexión. No se pudo cargar; vuelve a intentarlo.";
export const SESSION_EXPIRED_MESSAGE =
  "Tu sesión venció. No se completó la operación; vuelve a entrar e inténtalo de nuevo.";

export class OfflineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OfflineError";
  }
}

export class SessionExpiredError extends Error {
  readonly status = 401;
  constructor() {
    super(SESSION_EXPIRED_MESSAGE);
    this.name = "SessionExpiredError";
  }
}

function emit(name: string): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(name));
}

export function notifySessionExpired(): void {
  emit(SESSION_EXPIRED_EVENT);
}

export async function accessFetch(
  url: string,
  init: RequestInit = {},
  options?: { readOnly?: boolean }
): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const isWrite = !options?.readOnly && method !== "GET" && method !== "HEAD";

  let res: Response;
  try {
    res = await fetch(url, { ...init, credentials: "include", redirect: "manual" });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw err;
    if (isWrite) emit(OFFLINE_SAVE_EVENT);
    throw new OfflineError(isWrite ? OFFLINE_SAVE_MESSAGE : OFFLINE_READ_MESSAGE);
  }

  if (res.type === "opaqueredirect") {
    notifySessionExpired();
    throw new SessionExpiredError();
  }
  if (res.ok) emit(SESSION_OK_EVENT);
  return res;
}
