/**
 * Lead previo a `/demo`: solo localStorage (el guard cliente valida acceso).
 */

export const DEMO_LEAD_STORAGE_KEY = "demo_lead";

export type DemoLeadPayload = {
  name: string;
  email: string;
};

export function persistDemoLeadLocal(payload: DemoLeadPayload): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      DEMO_LEAD_STORAGE_KEY,
      JSON.stringify({
        name: payload.name.trim(),
        email: payload.email.trim(),
      })
    );
  } catch {
    /* quota / privado */
  }
}

export function readDemoLeadLocal(): DemoLeadPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DEMO_LEAD_STORAGE_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as Partial<DemoLeadPayload>;
    if (
      typeof o.name !== "string" ||
      typeof o.email !== "string" ||
      !o.email.includes("@")
    ) {
      return null;
    }
    return { name: o.name.trim(), email: o.email.trim() };
  } catch {
    return null;
  }
}

/** Añade `email` al href de registro si hay lead guardado y falta en la URL. */
export function appendDemoLeadEmailToRegisterHref(href: string): string {
  if (typeof window === "undefined") return href;
  const lead = readDemoLeadLocal();
  if (!lead?.email) return href;
  try {
    const base =
      href.startsWith("http://") || href.startsWith("https://")
        ? href
        : `${window.location.origin}${href.startsWith("/") ? "" : "/"}${href}`;
    const u = new URL(base);
    if (!u.searchParams.has("email")) {
      u.searchParams.set("email", lead.email);
    }
    return u.pathname + u.search + u.hash;
  } catch {
    return href;
  }
}
