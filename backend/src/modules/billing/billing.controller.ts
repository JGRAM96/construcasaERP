/**
 * POST /billing/create-checkout-session — Stripe Checkout (suscripción).
 */

import { Request, Response } from "express";
import type Stripe from "stripe";
import { prisma } from "../../core/db/prisma";
import { isAccountAdminRole } from "../../core/organizations/accountRole";
import {
  createCheckoutSession,
  createCustomerPortalSession,
  updateSubscriptionPlan,
  stripe,
  getSubscriptionPrimaryBillingInterval,
} from "./stripe.service";
import {
  getOrganizationIdFromMetadata,
  syncOrganizationFromSubscriptionAfterCheckout,
  type WebhookLogContext,
} from "./stripe.webhook";

function planTypeToTier(
  planType: string | null | undefined
): "basic" | "pro" | "enterprise" | null {
  const p = String(planType ?? "").toUpperCase();
  if (p === "BASIC") return "basic";
  if (p === "PRO") return "pro";
  if (p === "ENTERPRISE") return "enterprise";
  return null;
}

type BillingInterval = "month" | "year";

function parseBillingInterval(raw: unknown): BillingInterval {
  if (raw === "year" || raw === "annual" || raw === "yearly") {
    return "year";
  }
  return "month";
}

function getEnvPriceIdForTier(
  tier: "basic" | "pro" | "enterprise",
  interval: BillingInterval
): string | null {
  if (interval === "year") {
    if (tier === "basic") {
      return process.env.STRIPE_PRICE_BASIC_YEARLY?.trim() ?? null;
    }
    if (tier === "pro") {
      return process.env.STRIPE_PRICE_PRO_YEARLY?.trim() ?? null;
    }
    return process.env.STRIPE_PRICE_ENTERPRISE_YEARLY?.trim() ?? null;
  }
  if (tier === "basic") {
    return process.env.STRIPE_PRICE_BASIC?.trim() ?? null;
  }
  if (tier === "pro") {
    return process.env.STRIPE_PRICE_PRO?.trim() ?? null;
  }
  return process.env.STRIPE_PRICE_ENTERPRISE?.trim() ?? null;
}

function yearlyEnvConfigKey(tier: "basic" | "pro" | "enterprise"): string {
  if (tier === "basic") return "STRIPE_PRICE_BASIC_YEARLY";
  if (tier === "pro") return "STRIPE_PRICE_PRO_YEARLY";
  return "STRIPE_PRICE_ENTERPRISE_YEARLY";
}

function getUserEmail(req: Request): string | null {
  const u = req.user as { email?: string | null } | undefined;
  const fromJwt = u?.email?.trim();
  if (fromJwt) return fromJwt;
  return null;
}

export async function createCheckoutSessionHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: "Forbidden",
        message:
          "Se requiere organización activa (X-Organization-Id o membresía).",
      });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        error: "No autorizado",
        message: "Usuario no autenticado",
      });
      return;
    }

    if (!isAccountAdminRole(req.role)) {
      res.status(403).json({
        error: "FORBIDDEN",
        message:
          "Solo el propietario o un administrador puede gestionar la facturación.",
      });
      return;
    }

    const planContext = req.organizationPlanContext;
    if (!planContext) {
      res.status(500).json({
        error: "Organization plan context missing",
      });
      return;
    }

    const status = String(planContext.subscriptionStatus || "").toLowerCase();
    if (status === "active" || status === "trialing") {
      console.log("BLOCKED CHECKOUT", {
        organizationId: planContext.organizationId,
        subscriptionStatus: status,
      });
      res.status(409).json({
        error: "Ya tienes una suscripción activa",
        code: "ALREADY_SUBSCRIBED",
      });
      return;
    }

    const orgRow = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { stripeSubscriptionId: true },
    });

    const stripeCustomerRow = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { stripeCustomerId: true },
    });

    const stripeCustomerId = stripeCustomerRow?.stripeCustomerId?.trim();

    if (stripeCustomerId) {
      try {
        const subs = await stripe.subscriptions.list({
          customer: stripeCustomerId,
          status: "all",
          limit: 10,
        });

        const activeSub = subs.data.find((s) =>
          ["active", "trialing"].includes(String(s.status).toLowerCase())
        );

        if (activeSub) {
          console.log("BLOCKED CHECKOUT (STRIPE LIST)", {
            orgId: organizationId,
            customerId: stripeCustomerId,
            foundSubId: activeSub.id,
            status: activeSub.status,
          });

          res.status(409).json({
            error: "Ya tienes una suscripción activa",
            code: "ALREADY_SUBSCRIBED",
          });
          return;
        }
      } catch (err) {
        console.error("[billing] stripe list subscriptions error:", err);
        // No bloquear checkout por error de Stripe
      }
    }

    const subIdStored = orgRow?.stripeSubscriptionId?.trim();
    if (subIdStored) {
      try {
        const subLive = await stripe.subscriptions.retrieve(subIdStored);
        const live = String(subLive.status || "").toLowerCase();
        if (live === "active" || live === "trialing") {
          console.log("BLOCKED CHECKOUT (STRIPE REAL)", {
            orgId: organizationId,
            subscriptionId: subIdStored,
            status: subLive.status,
          });
          res.status(409).json({
            error: "Ya tienes una suscripción activa",
            code: "ALREADY_SUBSCRIBED",
          });
          return;
        }
      } catch (e) {
        console.error("[billing] createCheckoutSession stripe retrieve:", e);
        /* sub id en BD obsoleto o error transitorio: no bloquear checkout */
      }
    }

    console.log("CHECKOUT REQUEST", {
      orgId: organizationId,
      userId,
      subscriptionStatus: planContext.subscriptionStatus ?? null,
    });

    const {
      tier: tierRaw,
      trialDays: trialDaysRaw,
      billingInterval: billingIntervalRaw,
    } = req.body as {
      tier?: unknown;
      trialDays?: unknown;
      billingInterval?: unknown;
    };

    const allowedTiers = ["basic", "pro", "enterprise"] as const;
    if (
      typeof tierRaw !== "string" ||
      !allowedTiers.includes(tierRaw as (typeof allowedTiers)[number])
    ) {
      res.status(400).json({
        error: "Tier inválido",
      });
      return;
    }

    const tier = tierRaw as (typeof allowedTiers)[number];
    const billingInterval = parseBillingInterval(billingIntervalRaw);
    const priceId = getEnvPriceIdForTier(tier, billingInterval);
    if (!priceId) {
      const envHint =
        billingInterval === "year"
          ? `${yearlyEnvConfigKey(tier)} no está configurado en el servidor`
          : tier === "basic"
            ? "STRIPE_PRICE_BASIC no está configurado en el servidor"
            : tier === "pro"
              ? "STRIPE_PRICE_PRO no está configurado en el servidor"
              : "STRIPE_PRICE_ENTERPRISE no está configurado en el servidor";
      res.status(503).json({
        error: "STRIPE_CONFIG",
        message: envHint,
      });
      return;
    }

    let trialDays: number | undefined;
    if (trialDaysRaw !== undefined && trialDaysRaw !== null) {
      const n =
        typeof trialDaysRaw === "number"
          ? trialDaysRaw
          : Number(trialDaysRaw);
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) {
        res.status(400).json({
          error: "Validation error",
          message: "trialDays debe ser un entero >= 1",
        });
        return;
      }
      trialDays = n;
    }

    let email = getUserEmail(req);
    if (!email) {
      const row = await prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });
      email = row?.email?.trim() ?? null;
    }

    if (!email) {
      res.status(400).json({
        error: "Validation error",
        message: "No se pudo obtener el email del usuario",
      });
      return;
    }

    const url = await createCheckoutSession({
      organizationId,
      priceId,
      userEmail: email,
      trialDays,
    });

    if (!url) {
      res.status(500).json({
        error: "Stripe error",
        message: "No se pudo obtener la URL de Checkout",
      });
      return;
    }

    res.json({ url });
  } catch (err) {
    console.error("[billing] createCheckoutSession:", err);
    res.status(500).json({
      error: "Error al crear sesión de pago",
      message: err instanceof Error ? err.message : "Error desconocido",
    });
  }
}

/**
 * POST /billing/create-portal-session — Stripe Customer Billing Portal.
 */
export async function createPortalSessionHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: "Forbidden",
        message:
          "Se requiere organización activa (X-Organization-Id o membresía).",
      });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        error: "No autorizado",
        message: "Usuario no autenticado",
      });
      return;
    }

    if (!isAccountAdminRole(req.role)) {
      res.status(403).json({
        error: "FORBIDDEN",
        message:
          "Solo el propietario o un administrador puede gestionar la facturación.",
      });
      return;
    }

    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { stripeCustomerId: true },
    });

    if (!org?.stripeCustomerId?.trim()) {
      res.status(400).json({
        error: "No existe cliente Stripe",
      });
      return;
    }

    const url = await createCustomerPortalSession(org.stripeCustomerId.trim());
    if (!url) {
      res.status(500).json({
        error: "Error creando portal de cliente",
      });
      return;
    }

    res.json({ url });
  } catch {
    res.status(500).json({
      error: "Error creando portal de cliente",
    });
  }
}

/**
 * POST /billing/update-subscription — Cambiar price en la suscripción de Stripe (sin nuevo checkout).
 */
export async function updateSubscriptionHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: "Forbidden",
        message:
          "Se requiere organización activa (X-Organization-Id o membresía).",
      });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        error: "No autorizado",
        message: "Usuario no autenticado",
      });
      return;
    }

    if (!isAccountAdminRole(req.role)) {
      res.status(403).json({
        error: "FORBIDDEN",
        message:
          "Solo el propietario o un administrador puede gestionar la facturación.",
      });
      return;
    }

    const { tier: tierRaw } = req.body as { tier?: unknown };
    if (
      tierRaw !== "basic" &&
      tierRaw !== "pro" &&
      tierRaw !== "enterprise"
    ) {
      res.status(400).json({ error: "Tier inválido" });
      return;
    }
    const tier = tierRaw;

    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        stripeSubscriptionId: true,
        stripeCustomerId: true,
        planType: true,
      },
    });

    if (!org?.stripeSubscriptionId?.trim()) {
      res.status(400).json({
        error: "No hay suscripción activa",
      });
      return;
    }

    const subId = org.stripeSubscriptionId.trim();

    const stripeCustomerId = org.stripeCustomerId?.trim();
    if (!stripeCustomerId) {
      res.status(400).json({
        error: "Customer no configurado",
      });
      return;
    }

    let sub: Stripe.Subscription;
    try {
      sub = await stripe.subscriptions.retrieve(subId, {
        expand: ["items.data.price"],
      });
    } catch (err) {
      console.error("Stripe retrieve error:", err);
      res.status(500).json({
        error: "No se pudo validar la suscripción",
      });
      return;
    }

    const subCustomerId =
      typeof sub.customer === "string"
        ? sub.customer
        : sub.customer?.id;

    if (subCustomerId !== stripeCustomerId) {
      console.error("SUBSCRIPTION CUSTOMER MISMATCH", {
        orgId: organizationId,
        expectedCustomer: stripeCustomerId,
        actualCustomer: subCustomerId ?? sub.customer,
      });

      res.status(403).json({
        error: "Suscripción inválida",
      });
      return;
    }

    const allowedStatuses = ["active", "trialing"];

    if (!allowedStatuses.includes(String(sub.status))) {
      console.log("BLOCKED UPDATE - INVALID STATUS", {
        orgId: organizationId,
        subId,
        status: sub.status,
      });

      res.status(409).json({
        error: "No puedes modificar una suscripción en este estado",
        status: sub.status,
      });
      return;
    }

    const current = planTypeToTier(org.planType);
    if (current && current === tier) {
      res.status(400).json({ error: "Ya estás en este plan" });
      return;
    }

    const billingInterval: BillingInterval =
      getSubscriptionPrimaryBillingInterval(sub) ?? "month";

    const newPriceId = getEnvPriceIdForTier(tier, billingInterval);
    if (!newPriceId) {
      res.status(503).json({
        error: "STRIPE_CONFIG",
        message:
          billingInterval === "year"
            ? `${yearlyEnvConfigKey(tier)} no está configurado en el servidor`
            : "PriceId mensual no configurado",
      });
      return;
    }

    await updateSubscriptionPlan(subId, newPriceId);

    res.json({ success: true });
  } catch (err) {
    console.error("UPDATE SUB ERROR", err);
    res.status(500).json({
      error: "Error actualizando suscripción",
    });
  }
}

const CONFIRM_SESSION_CTX: WebhookLogContext = {
  stripeEventId: "confirm-session",
  stripeEventType: "checkout.session.confirmed",
};

/**
 * GET /billing/confirm-session?session_id= — Sincronizar org tras redirect de Checkout (misma
 * lógica que webhook `checkout.session.completed`).
 */
export async function confirmSessionHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const raw = req.query.session_id;
    const sessionId =
      typeof raw === "string"
        ? raw
        : Array.isArray(raw) && typeof raw[0] === "string"
          ? raw[0]
        : undefined;

    if (!sessionId || !sessionId.trim()) {
      res.status(400).json({ error: "session_id requerido" });
      return;
    }

    const organizationIdFromReq = req.organizationId;
    if (!organizationIdFromReq) {
      res.status(403).json({
        error: "Forbidden",
        message:
          "Se requiere organización activa (X-Organization-Id o membresía).",
      });
      return;
    }

    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        error: "No autorizado",
        message: "Usuario no autenticado",
      });
      return;
    }

    if (!isAccountAdminRole(req.role)) {
      res.status(403).json({
        error: "FORBIDDEN",
        message:
          "Solo el propietario o un administrador puede gestionar la facturación.",
      });
      return;
    }

    let session: Awaited<ReturnType<typeof stripe.checkout.sessions.retrieve>>;
    try {
      session = await stripe.checkout.sessions.retrieve(sessionId.trim());
    } catch (err) {
      console.error("Stripe session retrieve error:", err);
      res.status(500).json({ error: "Error validando sesión" });
      return;
    }

    const organizationId = getOrganizationIdFromMetadata(session.metadata);
    if (organizationId) {
      const org = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { stripeCustomerId: true },
      });
      if (org?.stripeCustomerId?.trim()) {
        const sessionCustomerId =
          typeof session.customer === "string"
            ? session.customer
            : session.customer && typeof session.customer === "object" && "id" in session.customer
              ? (session.customer as { id: string }).id
              : null;
        if (sessionCustomerId && sessionCustomerId !== org.stripeCustomerId.trim()) {
          res.status(403).json({
            error: "Sesión inválida para esta organización",
          });
          return;
        }
      }
    }

    const customerId =
      typeof session.customer === "string"
        ? session.customer
        : session.customer?.id;
    const subscriptionId =
      typeof session.subscription === "string"
        ? session.subscription
        : session.subscription?.id;

    if (!subscriptionId || !customerId || !organizationId) {
      res.status(400).json({ error: "Datos incompletos en sesión" });
      return;
    }

    if (organizationId !== organizationIdFromReq) {
      res.status(403).json({
        error: "La sesión no corresponde a esta organización",
      });
      return;
    }

    let sub: Awaited<ReturnType<typeof stripe.subscriptions.retrieve>>;
    try {
      sub = await stripe.subscriptions.retrieve(subscriptionId);
    } catch (err) {
      console.error("Stripe subscription retrieve error:", err);
      res.status(500).json({ error: "Error validando suscripción" });
      return;
    }

    try {
      await syncOrganizationFromSubscriptionAfterCheckout(CONFIRM_SESSION_CTX, {
        organizationId,
        customerId,
        subscription: sub,
      });
    } catch (e) {
      console.error("confirm-session sync error:", e);
      res.status(500).json({ error: "Error sincronizando suscripción" });
      return;
    }

    res.json({ success: true });
  } catch (err) {
    console.error("confirmSessionHandler:", err);
    res.status(500).json({ error: "Error interno" });
  }
}
