import { appendDemoLeadEmailToRegisterHref } from "@/lib/demoLeadGate";

/**
 * URLs de registro desde la demo (`/demo/*`).
 * Sin llamadas de red: solo construcción de query para analytics / atribución.
 */
export function buildDemoRegisterHref(source: string, screenPathname: string): string {
  const params = new URLSearchParams();
  params.set("source", source);
  params.set("screen", screenPathname);
  return `/register?${params.toString()}`;
}

/** Igual que `buildDemoRegisterHref` pero añade `email` si hay lead en localStorage. */
export function buildDemoRegisterHrefWithLead(
  source: string,
  screenPathname: string
): string {
  return appendDemoLeadEmailToRegisterHref(
    buildDemoRegisterHref(source, screenPathname)
  );
}

/** Subtítulo opcional del CTA flotante según pantalla (mensaje corto, no invasivo). */
export function getDemoFloatingSubtitle(pathname: string): string | null {
  if (pathname.includes("/dashboard")) {
    return "Lleva este control a tus obras en vivo.";
  }
  if (pathname === "/demo/payroll" || pathname.startsWith("/demo/payroll/")) {
    return "Evita errores caros en pagos.";
  }
  if (pathname === "/demo/financial") {
    return "Ve el costo real antes de que escape.";
  }
  if (/^\/demo\/projects\/[^/]+\/attendance$/.test(pathname)) {
    return "Que cada día quede registrado.";
  }
  if (pathname === "/demo/recibo") {
    return "Documenta cada pago en tu empresa.";
  }
  return "Prueba gratis con tus datos cuando quieras.";
}
