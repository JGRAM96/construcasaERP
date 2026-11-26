/**
 * Token de invitación entre pasos (accept-invite → login/register → /invitations/accept).
 * sessionStorage: misma pestaña. El parámetro `next` con `?token=` cubre otra pestaña o refresco.
 */
export const PENDING_INVITE_TOKEN_KEY = "tuvia_pending_invite_token";

function parseQueryToken(pathWithQuery: string): string | null {
  const q = pathWithQuery.includes("?") ? pathWithQuery.split("?")[1] : "";
  const token = new URLSearchParams(q).get("token")?.trim();
  return token && token.length > 0 ? token : null;
}

/** Token en rutas de invitación: `/accept-invite?token=` o `/invitations/accept?token=`. */
export function parseInviteTokenFromPath(pathWithQuery: string): string | null {
  if (
    !pathWithQuery.startsWith("/accept-invite") &&
    !pathWithQuery.startsWith("/invitations/accept")
  ) {
    return null;
  }
  return parseQueryToken(pathWithQuery);
}

/** Si `next` trae el token, lo guarda en sessionStorage. */
export function persistInviteTokenFromNextParam(next: string | null | undefined): void {
  if (typeof window === "undefined" || !next) {
    return;
  }
  const t = parseInviteTokenFromPath(next);
  if (t) {
    try {
      sessionStorage.setItem(PENDING_INVITE_TOKEN_KEY, t);
    } catch {
      /* private mode, quota */
    }
  }
}

/**
 * Ruta de retorno post-login: va directo a aceptar con token (sin pasar otra vez por resolve-token).
 */
export function buildAcceptInviteNextPath(token: string | null | undefined): string {
  if (token && token.length > 0) {
    return `/invitations/accept?token=${encodeURIComponent(token)}`;
  }
  return "/invitations/accept";
}
