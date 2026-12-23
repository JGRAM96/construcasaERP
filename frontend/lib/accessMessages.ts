/** Textos de las pantallas de acceso. Los usan el middleware (HTML) y la app (React). */

export const LOGOUT_PATH = "/cdn-cgi/access/logout";

export type AccessStatus = "unauthenticated" | "forbidden" | "unavailable" | "expired";

export const ACCESS_MESSAGES: Record<AccessStatus, { title: string; body: string }> = {
  unauthenticated: {
    title: "Entra por la dirección protegida",
    body: "No pudimos comprobar quién eres. Abre el sistema desde la dirección protegida (Cloudflare Access) e inicia sesión con tu correo.",
  },
  forbidden: {
    title: "Tu correo no está dado de alta; pide a tu administrador que te invite",
    body: "Si entraste con otra cuenta, sal y vuelve a entrar con el correo correcto.",
  },
  unavailable: {
    title: "Sistema no disponible, sigue con WhatsApp/Excel y avisa",
    body: "No se pudo comunicar con el sistema. Lo que no se haya guardado hay que capturarlo de nuevo cuando vuelva.",
  },
  expired: {
    title: "Tu sesión venció",
    body: "Vuelve a entrar para seguir usando el sistema.",
  },
};
