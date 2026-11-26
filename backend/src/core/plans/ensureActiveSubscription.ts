/**
 * Suscripción (Stripe) + prueba 14 días (trialEndsAt en Organization).
 * Debe ejecutarse después de `attachOrganizationId` y `ensureOrganizationPlan`
 * (carga `req.role` y `req.organizationPlanContext`).
 *
 * Con suscripción Stripe `active`/`trialing`, o sin suscripción Stripe y trial local vigente:
 * acceso completo (salvo allowlist y salvo que se indique otra regla en rutas concretas).
 *
 * Sin suscripción / trial vencido:
 * - `GET` y `HEAD`: permiten **lectura** (listados, detalle) salvo endpoints de "valor"
 *   (exportaciones, descargas PDF, URL firmada, etc.; ver `isGetHeadValueBlockedPath`).
 * - Otros métodos: 402, salvo allowlist mínima (orgs/me, plan, checkout) y `OPTIONS`.
 */

import { Request, Response, NextFunction } from "express";
import { INTERNAL_MODE } from "../config/internalMode";

const STRIPE_FULL_ACCESS = ["active", "trialing"] as const;

/**
 * Prefijos y rutas de referencia; la coincidencia real está en
 * `isGetHeadValueBlockedPath` (precisa) para no bloquear listados tipo `GET /projects/`.
 */
const BLOCKED_GET_PATHS = [
  "/contracts/…/download",
  "/export/",
  "/projects/…/export-summary",
  "/organizations/…/export",
  "/organization/…/export",
  "/storage/signed-url",
] as const;

const LEGAL_VARIABLES_EXACT = "/legal/variables";

function getRequestPathname(req: Request): string {
  const raw = req.originalUrl?.split("?")[0] ?? "";
  return raw;
}

/**
 * Facturación Stripe (checkout, etc.): debe poder ejecutarse sin subscripción activa.
 * Evita 402 en POST /billing/* si ensureActiveSubscription se aplica en la cadena.
 */
function isBillingPathBypass(req: Request): boolean {
  const path = getRequestPathname(req);
  if (path === "/billing" || path.startsWith("/billing/")) {
    return true;
  }
  return false;
}

/**
 * `GET`/`HEAD` de alto valor: sin suscripción → 402.
 * No usa los strings de `BLOCKED_GET_PATHS` con `.includes` globales (bloquearía listados).
 */
function isGetHeadValueBlockedPath(path: string): boolean {
  if (path === LEGAL_VARIABLES_EXACT) {
    return true;
  }
  if (path.startsWith("/export/")) {
    return true;
  }
  if (path.startsWith("/storage/signed-url")) {
    return true;
  }
  if (/\/contracts\/[^/]+\/download\/?$/.test(path)) {
    return true;
  }
  if (/\/projects\/[^/]+\/export-summary\/?$/.test(path)) {
    return true;
  }
  if (
    /^\/organizations\/[^/]+\/export\/?$/.test(path) ||
    /^\/organization\/[^/]+\/export\/?$/.test(path)
  ) {
    return true;
  }
  return false;
}

/**
 * Trial local (sin `stripeSubscriptionId` en org): `trialEndsAt` futuro.
 */
function isTrialNotExpired(
  trialEndsAt: Date | null | undefined,
  now: Date
): boolean {
  if (!trialEndsAt) return false;
  return trialEndsAt.getTime() > now.getTime();
}

function normalizeStripeStatus(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const t = String(raw).trim();
  return t === "" ? null : t;
}

function hasStripeLinkedSubscription(
  ctx: NonNullable<Request["organizationPlanContext"]>
): boolean {
  const id = ctx.stripeSubscriptionId;
  return typeof id === "string" && id.trim().length > 0;
}

/**
 * Puede usar la plataforma (misma lógica que `ensureActiveSubscription` interna).
 */
export function hasSubscriptionAccess(
  ctx: NonNullable<Request["organizationPlanContext"]>
): boolean {
  if (INTERNAL_MODE) return true;
  const now = new Date();
  if (hasStripeLinkedSubscription(ctx)) {
    const status = normalizeStripeStatus(ctx.subscriptionStatus);
    return (
      status !== null &&
      STRIPE_FULL_ACCESS.includes(status as (typeof STRIPE_FULL_ACCESS)[number])
    );
  }
  return isTrialNotExpired(ctx.trialEndsAt, now);
}

/**
 * @deprecated Nombre heredado; es sinónimo de `hasSubscriptionAccess` (acceso completo, no solo escritura).
 */
export function subscriptionAllowsWrites(
  ctx: NonNullable<Request["organizationPlanContext"]>
): boolean {
  return hasSubscriptionAccess(ctx);
}

/**
 * Rutas mínimas sin suscripción: listar orgs, iniciar pago. Sin esto, checkout o `/me` quedarían bloqueados.
 */
function isSubscriptionGateAllowlist(req: Request): boolean {
  const method = req.method.toUpperCase();
  const path = getRequestPathname(req);

  if (method === "GET" && path === "/organizations/me") {
    return true;
  }
  if (method === "POST" && path === "/billing/create-checkout-session") {
    return true;
  }
  if (method === "GET" && path === "/user/plan") {
    return true;
  }
  return false;
}

export function ensureActiveSubscription(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const ctx = req.organizationPlanContext;
  if (!ctx) {
    res.status(500).json({
      error: "Configuration error",
      message:
        "ensureOrganizationPlan debe ejecutarse antes de ensureActiveSubscription",
    });
    return;
  }

  if (req.method.toUpperCase() === "OPTIONS") {
    next();
    return;
  }

  if (isBillingPathBypass(req)) {
    next();
    return;
  }

  if (isSubscriptionGateAllowlist(req)) {
    next();
    return;
  }

  if (hasSubscriptionAccess(ctx)) {
    next();
    return;
  }

  const m = req.method.toUpperCase();
  if (m === "GET" || m === "HEAD") {
    const path = getRequestPathname(req);
    if (isGetHeadValueBlockedPath(path)) {
      const status = normalizeStripeStatus(ctx.subscriptionStatus);
      res.status(402).json({
        error: "SUBSCRIPTION_REQUIRED",
        message:
          "Se requiere suscripción activa, periodo de prueba con Stripe, o prueba de 14 días vigente.",
        currentStatus: status ?? "none",
        planType: ctx.planType,
        readOnly: true,
      });
      return;
    }
    next();
    return;
  }

  const status = normalizeStripeStatus(ctx.subscriptionStatus);
  res.status(402).json({
    error: "SUBSCRIPTION_REQUIRED",
    message:
      "Se requiere suscripción activa, periodo de prueba con Stripe, o prueba de 14 días vigente.",
    currentStatus: status ?? "none",
    planType: ctx.planType,
    readOnly: true,
  });
}
