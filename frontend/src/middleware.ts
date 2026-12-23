/**
 * Comprueba la identidad contra la API antes de mostrar la app y manda a onboarding si falta
 * organización. No es la barrera de seguridad (esa es la API). Sin caché: cada página pregunta.
 */

import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_MESSAGES, LOGOUT_PATH, type AccessStatus } from "@/lib/accessMessages";
import { PAYROLL_ENABLED, resolveApiUrl } from "@/lib/internalMode";
import { identityHeaders } from "@/lib/serverIdentity";
import { edgeErrorLog } from "./lib/devLog";

const API_TIMEOUT_MS = 8000;

type OrgFromApi = { id: string; onboardingCompleted?: boolean };

/** Rutas que ya no existen (acceso con contraseña, demo, facturación, sitio comercial). */
const REMOVED_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/auth",
  "/demo",
  "/demo-access",
  "/billing",
  "/config/billing",
  "/onboarding/choose-plan",
  "/nomina-construccion",
  "/control-costos-obra",
  "/plantilla-control-obra",
  "/software-control-obra",
];

function isUnder(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

/**
 * Dentro de Docker `request.nextUrl` trae la dirección interna (0.0.0.0:3000), inútil para el
 * navegador: se usa la dirección pública o, si no está definida (desarrollo), la cabecera Host.
 */
function redirectTo(request: NextRequest, pathname: string): NextResponse {
  const host = request.headers.get("host");
  const base =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || (host ? `http://${host}` : request.nextUrl.origin);
  return NextResponse.redirect(new URL(pathname, base));
}

/** Página autónoma (sin redirigir, para no crear bucles). Los textos son constantes propias. */
function statusPage(status: AccessStatus): NextResponse {
  const { title, body } = ACCESS_MESSAGES[status];
  const action =
    status === "forbidden"
      ? `<a href="${LOGOUT_PATH}" onclick="try{localStorage.clear();sessionStorage.clear()}catch(e){}">Salir</a>`
      : `<a href="">Volver a intentar</a>`;
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif;background:#f8fafc;color:#111827;text-align:center}main{max-width:420px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:32px}h1{font-size:1.2rem}a{display:inline-block;margin-top:12px;background:#1e3a8a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none}</style></head><body><main><h1>${title}</h1><p>${body}</p>${action}</main></body></html>`;
  const code = status === "unauthenticated" ? 401 : status === "forbidden" ? 403 : 503;
  return new NextResponse(html, {
    status: code,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  /** No aplicar gates a peticiones internas de Next (RSC, prefetch): evita romper la navegación. */
  if (
    search.includes("_rsc") ||
    Boolean(request.headers.get("next-router-prefetch")) ||
    request.headers.get("purpose") === "prefetch"
  ) {
    return NextResponse.next();
  }

  if (pathname === "/" || REMOVED_PATHS.some((p) => isUnder(pathname, p))) {
    return redirectTo(request, "/dashboard");
  }
  if (!PAYROLL_ENABLED && pathname.startsWith("/payroll")) {
    return redirectTo(request, "/dashboard");
  }

  let res: Response;
  let data: { organizations?: OrgFromApi[]; code?: string } | null;
  try {
    res = await fetch(`${resolveApiUrl()}/organizations/me`, {
      headers: { ...identityHeaders(request), Accept: "application/json" },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
    data = await res.json().catch(() => null);
  } catch (err) {
    edgeErrorLog("middleware.orgFetch", err instanceof Error ? err.message : "fetch_threw");
    return statusPage("unavailable");
  }

  if (res.status === 401) return statusPage("unauthenticated");
  if (res.status === 403 && data?.code === "USER_NOT_ALLOWED") return statusPage("forbidden");
  if (!res.ok || !Array.isArray(data?.organizations)) {
    edgeErrorLog("middleware.orgFetch", "organizations/me not ok", { status: res.status });
    return statusPage("unavailable");
  }

  if (isUnder(pathname, "/onboarding")) return NextResponse.next();

  if (!data.organizations.some((o) => o.onboardingCompleted)) {
    return redirectTo(request, "/onboarding/step-1");
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/|api/|icons/|logo/|favicon.ico|icon.png|manifest.json|robots.txt|og-image.png).*)",
  ],
};
