import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  ORG_GATE_COOKIE_NAME,
  ORG_GATE_TTL_SEC,
  parseOrgGateCookie,
  serializeOrgGateCookie,
  type OrgGateCookiePayload,
} from "@/lib/orgGate";
import { isAccountAdminRole } from "@/lib/accountRole";
import { devLog, edgeErrorLog } from "./lib/devLog";
import { INTERNAL_MODE, PAYROLL_ENABLED } from "@/lib/internalMode";

const API_URL =
  process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

type OrgFromApi = {
  id: string;
  name?: string;
  onboardingCompleted?: boolean;
  subscriptionStatus: string | null;
  trialEndsAt?: string | null;
  planType?: string | null;
  role?: string;
};

const ALLOWED_SUB = ["active", "trialing"];

function isPublicPath(pathname: string): boolean {
  if (pathname === "/") return true;
  if (pathname === "/login" || pathname === "/register") return true;
  if (pathname === "/forgot-password") return true;
  if (pathname === "/demo-access") return true;
  if (pathname.startsWith("/auth")) return true;
  /** Rutas demo con prefijo real: /demo y /demo/* (no /demo-access). */
  if (pathname === "/demo" || pathname.startsWith("/demo/")) return true;
  return false;
}

/** Rutas comerciales que no existen en la versión interna. */
function isInternalBlockedPath(pathname: string, nextParam: string | null): boolean {
  if (pathname === "/") return true;
  /** Registro solo para quien llega desde una invitación. */
  if (pathname === "/register") {
    const n = nextParam ?? "";
    return !(
      n.startsWith("/accept-invite") ||
      n.startsWith("/invitations") ||
      n.startsWith("/onboarding/step-1")
    );
  }
  if (pathname === "/demo-access" || pathname === "/demo" || pathname.startsWith("/demo/")) return true;
  if (pathname.startsWith("/billing")) return true;
  if (pathname.startsWith("/config/billing")) return true;
  if (pathname.startsWith("/onboarding/choose-plan")) return true;
  if (
    pathname.startsWith("/nomina-construccion") ||
    pathname.startsWith("/control-costos-obra") ||
    pathname.startsWith("/plantilla-control-obra") ||
    pathname.startsWith("/software-control-obra")
  ) {
    return true;
  }
  return false;
}

function isOnboardingPath(pathname: string): boolean {
  return pathname.startsWith("/onboarding");
}

function isBillingSuccess(pathname: string): boolean {
  return pathname.startsWith("/billing/success");
}

/**
 * Rutas de invitación: deben ser accesibles sin org y sin onboarding completado
 * (p. ej. enlace /accept-invite?token= tras registro, y /invitations/accept?token=).
 */
function isInvitationPath(pathname: string): boolean {
  return (
    pathname === "/accept-invite" || pathname.startsWith("/invitations")
  );
}

function clearOrgGateCookie(res: NextResponse): void {
  res.cookies.delete(ORG_GATE_COOKIE_NAME);
}

function setGreenGateCookie(res: NextResponse, payload: OrgGateCookiePayload) {
  res.cookies.set(ORG_GATE_COOKIE_NAME, serializeOrgGateCookie(payload), {
    path: "/",
    maxAge: ORG_GATE_TTL_SEC,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
  });
}

function copySupabaseCookies(from: NextResponse, to: NextResponse): void {
  from.cookies.getAll().forEach((c) => {
    to.cookies.set(c.name, c.value);
  });
}

/** Normaliza GET /organizations/me a lista de organizaciones (objeto único o array legacy). */
function normalizeOrgsFromMe(data: unknown): OrgFromApi[] {
  if (!data || typeof data !== "object") return [];
  const o = data as Record<string, unknown>;
  const raw =
    o.organizations ?? (Array.isArray(data) ? data : [data]);
  const list = Array.isArray(raw) ? raw : [];
  return list.filter(
    (item): item is OrgFromApi =>
      !!item &&
      typeof item === "object" &&
      typeof (item as OrgFromApi).id === "string"
  );
}

/**
 * Elige la organización más relevante para gates de onboarding/suscripción
 * (p. ej. empleado invitado en org con plan activo vs. empresa auto-creada sin plan).
 */
function isTrialNotExpired(trialEndsAt: string | null | undefined): boolean {
  if (!trialEndsAt) return false;
  const end = new Date(trialEndsAt);
  return !Number.isNaN(end.getTime()) && end.getTime() > Date.now();
}

function hasFullSubscriptionOrTrialAccess(o: OrgFromApi): boolean {
  const st = (o.subscriptionStatus ?? "").trim();
  if (st === "active" || st === "trialing") return true;
  return isTrialNotExpired(o.trialEndsAt);
}

function pickBestOrgFromMe(data: unknown): OrgFromApi | null {
  const orgs = normalizeOrgsFromMe(data);
  if (orgs.length === 0) return null;

  // Priority 1: org con suscripción activa donde el usuario no es cuenta admin (invitado operativo)
  let org = orgs.find(
    (o) =>
      ["active", "trialing"].includes(o.subscriptionStatus ?? "") &&
      !isAccountAdminRole(o.role)
  );

  // Priority 2: org con suscripción activa (incl. owner/admin)
  if (!org) {
    org = orgs.find((o) =>
      ["active", "trialing"].includes(o.subscriptionStatus ?? "")
    );
  }

  // Priority 3: trial de 14 días vigente (misma regla de acceso que el backend)
  if (!org) {
    org = orgs.find(
      (o) => hasFullSubscriptionOrTrialAccess(o) && !isAccountAdminRole(o.role)
    );
  }
  if (!org) {
    org = orgs.find((o) => hasFullSubscriptionOrTrialAccess(o));
  }

  // Priority 4: org con onboarding completado (puede faltar pago)
  if (!org) {
    org = orgs.find((o) => o.onboardingCompleted);
  }

  // Priority 5: primera org (fallback)
  if (!org) {
    org = orgs[0];
  }

  return org ?? null;
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  /** No aplicar gates a peticiones internas de Next (RSC, prefetch): evita romper navegación / hidratación. */
  if (
    search.includes("_rsc") ||
    Boolean(request.headers.get("next-router-prefetch")) ||
    request.headers.get("purpose") === "prefetch"
  ) {
    return NextResponse.next();
  }

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/robots")
  ) {
    return NextResponse.next();
  }

  devLog("[middleware] API_URL:", API_URL);

  /** Construcasa ERP: sin landing, registro, demo ni facturación. */
  if (INTERNAL_MODE && isInternalBlockedPath(pathname, request.nextUrl.searchParams.get("next"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (!PAYROLL_ENABLED && pathname.startsWith("/payroll")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  let supabaseResponse = NextResponse.next({ request });

  const allCookies = request.cookies.getAll();
  devLog(
    "[middleware] cookies present:",
    allCookies.map((c) => c.name)
  );
  devLog(
    "[middleware] SUPABASE_URL:",
    process.env.NEXT_PUBLIC_SUPABASE_URL?.substring(0, 40)
  );

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  devLog("[middleware] has user:", !!user);
  if (error) {
    devLog("[middleware] getUser error:", error.message);
  }

  devLog("[middleware] path:", pathname);

  const publicPath = isPublicPath(pathname);
  const onboardingPath = isOnboardingPath(pathname);
  const billingSuccess = isBillingSuccess(pathname);
  const invitationPath = isInvitationPath(pathname);

  // Gate 1: sin usuario → login (excepto rutas públicas, onboarding, billing success e invitaciones)
  if (!user && !publicPath && !onboardingPath && !billingSuccess && !invitationPath) {
    devLog("[middleware] no user, redirecting to:", "/login");
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname + request.nextUrl.search);
    const redirectResponse = NextResponse.redirect(url);
    copySupabaseCookies(supabaseResponse, redirectResponse);
    clearOrgGateCookie(redirectResponse);
    return redirectResponse;
  }

  // Logueado en login/register → dashboard
  if (
    user &&
    (pathname === "/login" ||
      pathname === "/register" ||
      pathname === "/forgot-password" ||
      pathname === "/auth/login")
  ) {
    devLog("[middleware] user on auth page, redirecting to:", "/dashboard");
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    const redirectResponse = NextResponse.redirect(url);
    copySupabaseCookies(supabaseResponse, redirectResponse);
    return redirectResponse;
  }

  // Sin org check: público, onboarding, billing success, invitaciones, o sin sesión
  if (!user || publicPath || onboardingPath || billingSuccess || invitationPath) {
    if (!user && pathname === "/login") {
      clearOrgGateCookie(supabaseResponse);
    }
    return supabaseResponse;
  }

  // --- Desde aquí: usuario autenticado en ruta protegida ---

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const token = session?.access_token;

  if (!token) {
    devLog("[middleware] no access_token, redirecting to:", "/login");
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname + request.nextUrl.search);
    const redirectResponse = NextResponse.redirect(url);
    copySupabaseCookies(supabaseResponse, redirectResponse);
    clearOrgGateCookie(redirectResponse);
    return redirectResponse;
  }

  const cached = parseOrgGateCookie(
    request.cookies.get(ORG_GATE_COOKIE_NAME)?.value
  );
  const cacheAllowsApp =
    cached &&
    cached.onboardingCompleted &&
    (INTERNAL_MODE ||
      ALLOWED_SUB.includes(cached.subscriptionStatus ?? "") ||
      cached.trialNotExpired === true);
  if (cacheAllowsApp) {
    devLog("[middleware] org gate cache hit, skip fetch");
    return supabaseResponse;
  }

  let org: OrgFromApi | null = null;

  try {
    devLog("[middleware] fetching org:", `${API_URL}/organizations/me`);
    const res = await fetch(`${API_URL}/organizations/me`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      cache: "no-store",
    });

    devLog("[middleware] org fetch status:", res.status);

    const rawBody = await res.text();
    devLog("[middleware] org response body (raw):", rawBody);

    if (!res.ok) {
      edgeErrorLog("middleware.orgFetch", "organizations/me not ok", {
        status: res.status,
      });
      clearOrgGateCookie(supabaseResponse);
      return supabaseResponse;
    }

    let data: unknown;
    try {
      data = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      edgeErrorLog("middleware.orgFetch", "invalid_json_response", {
        status: res.status,
      });
      clearOrgGateCookie(supabaseResponse);
      return supabaseResponse;
    }

    devLog("[middleware] org data (parsed):", JSON.stringify(data));

    org = pickBestOrgFromMe(data);
  } catch (err) {
    edgeErrorLog(
      "middleware.orgFetch",
      err instanceof Error ? err.message : "fetch_threw"
    );
    clearOrgGateCookie(supabaseResponse);
    return supabaseResponse;
  }

  if (!org) {
    clearOrgGateCookie(supabaseResponse);
    devLog("[middleware] redirecting to:", "/onboarding/step-1", "(no org)");
    const url = request.nextUrl.clone();
    url.pathname = "/onboarding/step-1";
    const redirectResponse = NextResponse.redirect(url);
    copySupabaseCookies(supabaseResponse, redirectResponse);
    clearOrgGateCookie(redirectResponse);
    return redirectResponse;
  }

  if (!org.onboardingCompleted) {
    clearOrgGateCookie(supabaseResponse);
    devLog(
      "[middleware] redirecting to:",
      "/onboarding/step-1",
      "(onboarding incomplete)"
    );
    const url = request.nextUrl.clone();
    url.pathname = "/onboarding/step-1";
    const redirectResponse = NextResponse.redirect(url);
    copySupabaseCookies(supabaseResponse, redirectResponse);
    clearOrgGateCookie(redirectResponse);
    return redirectResponse;
  }

  if (pathname.startsWith("/config/billing")) {
    devLog("[middleware] allow /config/billing without active subscription");
    return supabaseResponse;
  }

  const activeStatuses = ["active", "trialing"];
  const subscriptionStatus = org.subscriptionStatus ?? null;
  const subOk =
    subscriptionStatus != null && activeStatuses.includes(subscriptionStatus);

  const organizationId = org.id;

  const trialNotExpired = isTrialNotExpired(org.trialEndsAt);
  const hasAccess = INTERNAL_MODE || subOk || trialNotExpired;

  if (!hasAccess) {
    devLog(
      "[middleware] no subscription ni trial vigente, redirect a /config/billing"
    );
    const url = request.nextUrl.clone();
    url.pathname = "/config/billing";
    url.search = "";
    const redirectResponse = NextResponse.redirect(url);
    copySupabaseCookies(supabaseResponse, redirectResponse);
    clearOrgGateCookie(redirectResponse);
    return redirectResponse;
  }

  const payload: OrgGateCookiePayload = {
    exp: Date.now() + ORG_GATE_TTL_SEC * 1000,
    onboardingCompleted: true,
    subscriptionStatus,
    organizationId,
    subscriptionReadOnly: false,
    trialNotExpired,
  };
  setGreenGateCookie(supabaseResponse, payload);

  devLog("[middleware] org gate set, full access (Stripe o trial 14d)");

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all request paths EXCEPT:
     * - _next/static, _next/image
     * - favicon.ico, manifest.json
     * - api/ (Route Handlers)
     * - billing/success, billing/webhook (opcional: menos trabajo en edge)
     * - icons/, logo/, images/
     * - archivos con extensión común
     */
    "/((?!_next/static|_next/image|favicon\\.ico|manifest\\.json|icons/|logo/|images/|api/|billing/success|billing/webhook|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|otf|css|js)$).*)",
  ],
};
