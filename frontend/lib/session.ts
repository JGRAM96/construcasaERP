/** Sesión: la identidad la pone Cloudflare Access; la API la confirma en `/auth/me`. */

import { accessFetch, SessionExpiredError } from "@/lib/accessFetch";
import { LOGOUT_PATH, type AccessStatus } from "@/lib/accessMessages";
import { resolveApiUrl } from "@/lib/internalMode";
import { clearPersistedQueryStorage } from "@/lib/rqPersistence";

export type SessionUser = { id: string; email: string; name: string | null };

export class SessionError extends Error {
  constructor(readonly accessStatus: AccessStatus) {
    super(accessStatus);
    this.name = "SessionError";
  }
}

const LAST_USER_KEY = "tuvia.session.uid";

/** Si otra persona usa el mismo navegador, no debe ver listados guardados de la anterior. */
function dropCacheOfPreviousUser(userId: string): void {
  try {
    if (window.localStorage.getItem(LAST_USER_KEY) !== userId) {
      clearPersistedQueryStorage();
      window.localStorage.setItem(LAST_USER_KEY, userId);
    }
  } catch {
    // almacenamiento bloqueado
  }
}

/** Lanza `SessionError` con el motivo cuando no hay sesión utilizable. */
export async function getSessionUser(): Promise<SessionUser> {
  let res: Response;
  try {
    res = await accessFetch(`${resolveApiUrl()}/auth/me`, { cache: "no-store" });
  } catch (err) {
    throw new SessionError(err instanceof SessionExpiredError ? "expired" : "unavailable");
  }

  const body = (await res.json().catch(() => null)) as
    | { user?: SessionUser; code?: string }
    | null;

  if (res.status === 401) throw new SessionError("unauthenticated");
  if (res.status === 403 && body?.code === "USER_NOT_ALLOWED") {
    throw new SessionError("forbidden");
  }
  if (!res.ok || !body?.user?.id) throw new SessionError("unavailable");

  if (typeof window !== "undefined") dropCacheOfPreviousUser(body.user.id);
  return body.user;
}

/** Borra lo que la app guardó en este navegador y cierra la sesión de Access. */
export function logout(): void {
  try {
    window.localStorage.clear();
    window.sessionStorage.clear();
  } catch {
    // almacenamiento bloqueado
  }
  window.location.href = LOGOUT_PATH;
}
