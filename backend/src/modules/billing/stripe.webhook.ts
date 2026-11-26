/**
 * Webhook Stripe: fuente de verdad para plan y datos de facturación (no confiar en el frontend).
 * Requiere body RAW y STRIPE_WEBHOOK_SECRET. Registrar en app ANTES de express.json().
 *
 * Idempotencia: cada `event.id` se registra en `StripeWebhookEvent`; reintentos de Stripe no duplican efectos.
 */

import type { Request, Response } from "express";
import type Stripe from "stripe";
import { OrganizationPlanType, Prisma } from "@prisma/client";
import { prisma } from "../../core/db/prisma";
import { sendAdminAlert } from "../../core/alerts/adminAlert";
import {
  sendEmail,
  escapeHtml,
  normalizeFrontendBaseUrl,
} from "../../core/email/email.service";
import { stripe } from "./stripe.service";

export type WebhookLogContext = {
  stripeEventId: string;
  stripeEventType: string;
};

export type PricePlanMappingResult =
  | { ok: true; planType: OrganizationPlanType }
  | {
      ok: false;
      reason: "unknown_price" | "missing_price";
      priceId: string | null;
    };

function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
  );
}

function shouldSetPendingReviewOnUnknownPrice(): boolean {
  const v = process.env.STRIPE_SET_PENDING_REVIEW_ON_UNKNOWN_PRICE?.trim().toLowerCase();
  return v !== "false" && v !== "0" && v !== "no";
}

function getBillingAlertWebhookUrl(): string | null {
  const u = process.env.STRIPE_BILLING_ALERT_WEBHOOK_URL?.trim();
  return u || null;
}

/**
 * Log JSON en una línea (filtrable en APM / Cloud Logging / Datadog).
 */
export function logStripeWebhookStructured(
  level: "info" | "warn" | "error",
  ctx: WebhookLogContext,
  fields: Record<string, unknown>
): void {
  const payload = {
    component: "stripe_webhook",
    severity: level,
    stripeEventId: ctx.stripeEventId,
    stripeEventType: ctx.stripeEventType,
    ts: new Date().toISOString(),
    ...fields,
  };
  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

/**
 * POST opcional (Slack, internal alert, etc.). No bloquea el webhook; fallos solo se loguean.
 */
function notifyBillingAlertHook(payload: Record<string, unknown>): void {
  const url = getBillingAlertWebhookUrl();
  if (!url) return;
  void fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      source: "tuvia_stripe_webhook",
      ts: new Date().toISOString(),
      ...payload,
    }),
  }).catch((err) => {
    console.error(
      JSON.stringify({
        component: "stripe_webhook",
        severity: "error",
        msg: "billing_alert_hook_failed",
        error: err instanceof Error ? err.message : String(err),
      })
    );
  });
}

/**
 * Mapea price_id de Stripe a plan (STRIPE_PRICE_BASIC / PRO / ENTERPRISE).
 * No lanza: resultado explícito para logging y `billing_pending_review`.
 */
export function mapPriceIdToPlanType(
  priceId: string | undefined
): PricePlanMappingResult {
  const basic = process.env.STRIPE_PRICE_BASIC?.trim();
  const basicYearly = process.env.STRIPE_PRICE_BASIC_YEARLY?.trim();
  const pro = process.env.STRIPE_PRICE_PRO?.trim();
  const proYearly = process.env.STRIPE_PRICE_PRO_YEARLY?.trim();
  const ent = process.env.STRIPE_PRICE_ENTERPRISE?.trim();
  const entYearly = process.env.STRIPE_PRICE_ENTERPRISE_YEARLY?.trim();
  const pid = priceId?.trim() || null;
  if (!pid) {
    return { ok: false, reason: "missing_price", priceId: null };
  }
  if (basic && pid === basic) {
    return { ok: true, planType: OrganizationPlanType.BASIC };
  }
  if (basicYearly && pid === basicYearly) {
    return { ok: true, planType: OrganizationPlanType.BASIC };
  }
  if (pro && pid === pro) {
    return { ok: true, planType: OrganizationPlanType.PRO };
  }
  if (proYearly && pid === proYearly) {
    return { ok: true, planType: OrganizationPlanType.PRO };
  }
  if (ent && pid === ent) {
    return { ok: true, planType: OrganizationPlanType.ENTERPRISE };
  }
  if (entYearly && pid === entYearly) {
    return { ok: true, planType: OrganizationPlanType.ENTERPRISE };
  }
  return { ok: false, reason: "unknown_price", priceId: pid };
}

export function getOrganizationIdFromMetadata(
  meta: Stripe.Metadata | null | undefined
): string | null {
  const id = meta?.organizationId;
  return id && typeof id === "string" && id.trim() ? id.trim() : null;
}

/**
 * Selecciona un ítem “principal” de forma determinista.
 * 1) Objeto `price` expandido con `type === "recurring"` (nunca se lee `.type` en un string).
 * 2) Referencia: `price` string o objeto con `id` (p. ej. one_time / no expandido).
 */
function getPrimarySubscriptionItem(
  subscription: Stripe.Subscription
): Stripe.SubscriptionItem | null {
  const items = subscription.items.data;
  if (!items.length) {
    return null;
  }
  for (const item of items) {
    const p = item.price;
    if (p == null) {
      continue;
    }
    if (typeof p === "string") {
      continue;
    }
    if (
      typeof p === "object" &&
      p !== null &&
      "type" in p &&
      (p as Stripe.Price).type === "recurring"
    ) {
      return item;
    }
  }
  for (const item of items) {
    const p = item.price as Stripe.Price | string | null | undefined;
    if (p == null) {
      continue;
    }
    if (typeof p === "string" && p.trim() !== "") {
      return item;
    }
    if (typeof p === "object" && p !== null && "id" in p) {
      const id = (p as { id?: string | null }).id;
      if (typeof id === "string" && id.trim() !== "") {
        return item;
      }
    }
  }
  return null;
}

function getPriceIdFromSubscriptionItem(
  item: Stripe.SubscriptionItem
): string | null {
  const p = item.price as Stripe.Price | string | null | undefined;
  if (typeof p === "string" && p.trim()) {
    return p.trim();
  }
  if (p && typeof p === "object" && "id" in p && typeof p.id === "string") {
    return p.id;
  }
  return null;
}

/** Fin de periodo actual (Stripe API reciente: por ítem de suscripción). */
function strEq(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  return (a ?? "") === (b ?? "");
}

function getSubscriptionCurrentPeriodEndUnix(
  subscription: Stripe.Subscription,
  ctx: WebhookLogContext,
  organizationId: string,
  subscriptionId: string
): number | null {
  const primaryItem = getPrimarySubscriptionItem(subscription);
  if (!primaryItem) {
    logStripeWebhookStructured("error", ctx, {
      msg: "subscription_missing_primary_item",
      organizationId,
      subscriptionId,
    });
  } else {
    const fromItem = primaryItem.current_period_end;
    if (typeof fromItem === "number") {
      return fromItem;
    }
  }
  const legacy = (
    subscription as unknown as { current_period_end?: number }
  ).current_period_end;
  return typeof legacy === "number" ? legacy : null;
}

function getInvoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const nested =
    invoice.parent?.subscription_details?.subscription ?? null;
  if (typeof nested === "string") return nested;
  if (nested && typeof nested === "object" && "id" in nested) {
    return nested.id;
  }
  const legacy = (
    invoice as unknown as {
      subscription?: string | Stripe.Subscription | null;
    }
  ).subscription;
  if (typeof legacy === "string") return legacy;
  if (legacy && typeof legacy === "object" && "id" in legacy) {
    return legacy.id;
  }
  return null;
}

async function shouldSkipStripeActiveSync(
  organizationId: string,
  priceId: string,
  subscriptionId: string,
  subscription: Stripe.Subscription
): Promise<boolean> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      subscriptionStatus: true,
      stripePriceId: true,
      stripeSubscriptionId: true,
    },
  });
  if (!org) {
    return false;
  }
  const incoming = {
    status: String(subscription.status),
    priceId,
    subscriptionId,
  };
  const isSame =
    org.subscriptionStatus === incoming.status &&
    org.stripePriceId === incoming.priceId &&
    org.stripeSubscriptionId === incoming.subscriptionId;
  return isSame;
}

async function applyActiveSubscription(
  ctx: WebhookLogContext,
  organizationId: string,
  customerId: string,
  subscriptionId: string,
  priceId: string,
  subscription: Stripe.Subscription
): Promise<void> {
  const mapping = mapPriceIdToPlanType(priceId);
  const periodUnix = getSubscriptionCurrentPeriodEndUnix(
    subscription,
    ctx,
    organizationId,
    subscriptionId
  );
  const periodEnd = periodUnix ? new Date(periodUnix * 1000) : null;
  const markReview = shouldSetPendingReviewOnUnknownPrice();

  const baseStripeData = {
    isTrial: false,
    trialEndsAt: null,
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscriptionId,
    stripePriceId: priceId,
    subscriptionStatus: subscription.status,
    currentPeriodEnd: periodEnd,
  };

  const noOp = await shouldSkipStripeActiveSync(
    organizationId,
    priceId,
    subscriptionId,
    subscription
  );
  if (noOp) {
    console.log("Stripe sync (no-op)", { organizationId, reason: "unchanged" });
    return;
  }

  if (!mapping.ok) {
    logStripeWebhookStructured("error", ctx, {
      msg: "stripe_price_mapping_failed",
      organizationId,
      priceId: mapping.priceId,
      reason: mapping.reason,
      envPriceIdsConfigured: {
        basic: Boolean(process.env.STRIPE_PRICE_BASIC?.trim()),
        basicYearly: Boolean(process.env.STRIPE_PRICE_BASIC_YEARLY?.trim()),
        pro: Boolean(process.env.STRIPE_PRICE_PRO?.trim()),
        proYearly: Boolean(process.env.STRIPE_PRICE_PRO_YEARLY?.trim()),
        enterprise: Boolean(process.env.STRIPE_PRICE_ENTERPRISE?.trim()),
        enterpriseYearly: Boolean(
          process.env.STRIPE_PRICE_ENTERPRISE_YEARLY?.trim()
        ),
      },
    });

    notifyBillingAlertHook({
      alert: "stripe_price_mapping_failed",
      organizationId,
      priceId: mapping.priceId,
      reason: mapping.reason,
      stripeEventId: ctx.stripeEventId,
      stripeEventType: ctx.stripeEventType,
    });

    await prisma.organization.update({
      where: { id: organizationId },
      data: {
        ...baseStripeData,
        ...(markReview ? { billingPendingReview: true } : {}),
      },
    });
    return;
  }

  await prisma.organization.update({
    where: { id: organizationId },
    data: {
      planType: mapping.planType,
      billingPendingReview: false,
      ...baseStripeData,
    },
  });
}

/**
 * Sincroniza `Organization` desde una `Subscription` (misma lógica que
 * `checkout.session.completed` / `applyActiveSubscription`).
 */
export async function syncOrganizationFromSubscriptionAfterCheckout(
  ctx: WebhookLogContext,
  options: {
    organizationId: string;
    customerId: string;
    subscription: Stripe.Subscription;
  }
): Promise<void> {
  const { organizationId, customerId, subscription } = options;
  const primaryItem = getPrimarySubscriptionItem(subscription);
  const priceId = primaryItem
    ? getPriceIdFromSubscriptionItem(primaryItem)
    : null;
  if (!primaryItem || !priceId) {
    logStripeWebhookStructured("error", ctx, {
      msg: "subscription_missing_primary_item",
      organizationId,
      subscriptionId: subscription.id,
    });
    throw new Error("subscription_missing_primary_item");
  }
  await applyActiveSubscription(
    ctx,
    organizationId,
    customerId,
    subscription.id,
    priceId,
    subscription
  );
}

async function applySubscriptionCanceled(
  organizationId: string
): Promise<void> {
  const existing = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      subscriptionStatus: true,
      stripeSubscriptionId: true,
      stripePriceId: true,
    },
  });
  if (
    existing &&
    strEq(existing.subscriptionStatus, "canceled") &&
    !existing.stripeSubscriptionId &&
    !existing.stripePriceId
  ) {
    console.log("Stripe sync (no-op)", { organizationId, reason: "already_canceled" });
    return;
  }

  const orgLabel = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { name: true },
  });

  await prisma.organization.update({
    where: { id: organizationId },
    data: {
      planType: OrganizationPlanType.BASIC,
      subscriptionStatus: "canceled",
      stripeSubscriptionId: null,
      stripePriceId: null,
      currentPeriodEnd: null,
      billingPendingReview: false,
    },
  });

  sendAdminAlert(
    `Organización "${orgLabel?.name ?? organizationId}" — suscripción cancelada (Stripe) [${organizationId}]`
  );
}

async function handleCheckoutSessionCompleted(
  ctx: WebhookLogContext,
  session: Stripe.Checkout.Session
): Promise<void> {
  const organizationId = getOrganizationIdFromMetadata(session.metadata);
  if (!organizationId) {
    logStripeWebhookStructured("warn", ctx, {
      msg: "checkout_session_missing_organization_metadata",
    });
    return;
  }

  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id;
  const subscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id;

  if (!customerId || !subscriptionId) {
    logStripeWebhookStructured("warn", ctx, {
      msg: "checkout_session_missing_customer_or_subscription",
      organizationId,
    });
    return;
  }

  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const primaryItem = getPrimarySubscriptionItem(sub);
  const priceId = primaryItem
    ? getPriceIdFromSubscriptionItem(primaryItem)
    : null;
  if (!primaryItem || !priceId) {
    logStripeWebhookStructured("error", ctx, {
      msg: "subscription_missing_primary_item",
      organizationId,
      subscriptionId,
    });
    return;
  }

  await applyActiveSubscription(
    ctx,
    organizationId,
    customerId,
    subscriptionId,
    priceId,
    sub
  );
}

async function handleInvoicePaid(
  ctx: WebhookLogContext,
  invoice: Stripe.Invoice
): Promise<void> {
  const subId = getInvoiceSubscriptionId(invoice);
  if (!subId) return;

  const sub = await stripe.subscriptions.retrieve(subId);
  const organizationId = getOrganizationIdFromMetadata(sub.metadata);
  if (!organizationId) {
    logStripeWebhookStructured("warn", ctx, {
      msg: "invoice_paid_subscription_missing_organization_metadata",
      subscriptionId: sub.id,
    });
    return;
  }

  const customerId =
    typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
  if (!customerId) return;

  const primaryItem = getPrimarySubscriptionItem(sub);
  const priceId = primaryItem
    ? getPriceIdFromSubscriptionItem(primaryItem)
    : null;
  if (!primaryItem || !priceId) {
    logStripeWebhookStructured("error", ctx, {
      msg: "subscription_missing_primary_item",
      organizationId,
      subscriptionId: sub.id,
    });
    return;
  }

  await applyActiveSubscription(
    ctx,
    organizationId,
    customerId,
    sub.id,
    priceId,
    sub
  );
}

/**
 * Solo observabilidad: no actualiza BD ni cancela la suscripción.
 * Intenta asegurar fila en `stripe_webhook_events` para análisis (idempotente: suele existir por el registro al entrar al webhook).
 */
async function handleInvoicePaymentFailed(
  ctx: WebhookLogContext,
  invoice: Stripe.Invoice
): Promise<void> {
  try {
    await prisma.stripeWebhookEvent.create({
      data: {
        id: ctx.stripeEventId,
        eventType: "invoice.payment_failed",
        receivedAt: new Date(),
      },
    });
  } catch (e) {
    if (!isUniqueConstraintViolation(e)) {
      throw e;
    }
  }

  const subscriptionId = getInvoiceSubscriptionId(invoice);
  const customerId =
    typeof invoice.customer === "string"
      ? invoice.customer
      : invoice.customer?.id ?? null;

  await prisma.stripeWebhookEvent
    .update({
      where: { id: ctx.stripeEventId },
      data: {
        customerId: customerId ?? null,
        subscriptionId: subscriptionId ?? null,
      },
    })
    .catch(() => {
      /* fila asegurada en handler principal; actualización no crítica */
    });

  if (!subscriptionId) {
    logStripeWebhookStructured("warn", ctx, {
      msg: "invoice_payment_failed",
      customerId: customerId ?? undefined,
    });
    sendAdminAlert(
      `Pago fallido: sin subscription en factura — customer ${customerId ?? "n/a"} event ${ctx.stripeEventId}`
    );
    return;
  }

  let organizationId: string | null = null;
  try {
    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    organizationId = getOrganizationIdFromMetadata(sub.metadata);
  } catch (e) {
    logStripeWebhookStructured("error", ctx, {
      msg: "invoice_payment_failed_subscription_retrieve_failed",
      subscriptionId,
      error: e instanceof Error ? e.message : String(e),
    });
  }

  logStripeWebhookStructured("warn", ctx, {
    msg: "invoice_payment_failed",
    customerId: customerId ?? undefined,
    subscriptionId: subscriptionId ?? undefined,
    ...(organizationId ? { organizationId } : {}),
  });

  sendAdminAlert(
    `Pago fallido: org ${organizationId ?? "?"}, sub ${subscriptionId}, customer ${customerId ?? "n/a"} [${ctx.stripeEventId}]`
  );

  if (organizationId) {
    try {
      const orgRow = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { owner: { select: { email: true } } },
      });
      const userEmail = orgRow?.owner?.email?.trim();
      if (userEmail) {
        const base = normalizeFrontendBaseUrl() || "https://tuvia.com.mx";
        const billingUrl = `${base}/config/billing`;
        void sendEmail({
          to: userEmail,
          subject: "Problema con tu pago",
          html: `
    <p>Tu suscripción tuvo un problema.</p>
    <p>Actualiza tu método de pago aquí:</p>
    <p><a href="${escapeHtml(billingUrl)}">${escapeHtml(billingUrl)}</a></p>
  `,
        });
      }
    } catch (err) {
      logStripeWebhookStructured("warn", ctx, {
        msg: "invoice_payment_failed_email_error",
        organizationId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}

async function handleSubscriptionUpdated(
  ctx: WebhookLogContext,
  sub: Stripe.Subscription
): Promise<void> {
  const organizationId = getOrganizationIdFromMetadata(sub.metadata);
  if (!organizationId) {
    logStripeWebhookStructured("warn", ctx, {
      msg: "subscription_updated_missing_organization_metadata",
      subscriptionId: sub.id,
    });
    return;
  }

  const customerId =
    typeof sub.customer === "string" ? sub.customer : sub.customer?.id;

  if (
    sub.status === "canceled" ||
    sub.status === "unpaid" ||
    sub.status === "incomplete_expired"
  ) {
    await applySubscriptionCanceled(organizationId);
    return;
  }

  if (sub.status === "past_due") {
    const row = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { name: true },
    });
    sendAdminAlert(
      `Organización "${row?.name ?? organizationId}" — suscripción past_due (sub ${sub.id}) [${organizationId}]`
    );
  }

  if (!customerId) {
    logStripeWebhookStructured("warn", ctx, {
      msg: "subscription_updated_missing_customer_or_price",
      organizationId,
      status: sub.status,
    });
    return;
  }

  const primaryItem = getPrimarySubscriptionItem(sub);
  const priceId = primaryItem
    ? getPriceIdFromSubscriptionItem(primaryItem)
    : null;
  if (!primaryItem || !priceId) {
    logStripeWebhookStructured("error", ctx, {
      msg: "subscription_missing_primary_item",
      organizationId,
      subscriptionId: sub.id,
    });
    return;
  }

  await applyActiveSubscription(
    ctx,
    organizationId,
    customerId,
    sub.id,
    priceId,
    sub
  );
}

async function handleSubscriptionDeleted(
  ctx: WebhookLogContext,
  sub: Stripe.Subscription
): Promise<void> {
  const organizationId = getOrganizationIdFromMetadata(sub.metadata);
  if (!organizationId) {
    logStripeWebhookStructured("warn", ctx, {
      msg: "subscription_deleted_missing_organization_metadata",
      subscriptionId: sub.id,
    });
    return;
  }
  await applySubscriptionCanceled(organizationId);
}

async function dispatchStripeEvent(
  ctx: WebhookLogContext,
  event: Stripe.Event
): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed":
      await handleCheckoutSessionCompleted(
        ctx,
        event.data.object as Stripe.Checkout.Session
      );
      break;
    case "invoice.paid":
      await handleInvoicePaid(ctx, event.data.object as Stripe.Invoice);
      break;
    case "invoice.payment_failed":
      await handleInvoicePaymentFailed(
        ctx,
        event.data.object as Stripe.Invoice
      );
      break;
    case "customer.subscription.updated":
      await handleSubscriptionUpdated(
        ctx,
        event.data.object as Stripe.Subscription
      );
      break;
    case "customer.subscription.deleted":
      await handleSubscriptionDeleted(
        ctx,
        event.data.object as Stripe.Subscription
      );
      break;
    default:
      break;
  }
}

export async function stripeWebhookHandler(
  req: Request,
  res: Response
): Promise<void> {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    console.error(
      JSON.stringify({
        component: "stripe_webhook",
        severity: "error",
        msg: "webhook_secret_missing",
        ts: new Date().toISOString(),
      })
    );
    res.status(503).json({ error: "Webhook no configurado" });
    return;
  }

  const sig = req.headers["stripe-signature"];
  if (!sig || typeof sig !== "string") {
    res.status(400).send("Missing stripe-signature");
    return;
  }

  const rawBody = req.body;
  const payload: Buffer = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(
        typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody ?? {})
      );

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(payload, sig, secret);
  } catch (err) {
    console.error(
      JSON.stringify({
        component: "stripe_webhook",
        severity: "error",
        msg: "signature_verification_failed",
        ts: new Date().toISOString(),
        error: err instanceof Error ? err.message : String(err),
      })
    );
    res
      .status(400)
      .send(
        `Webhook Error: ${err instanceof Error ? err.message : "invalid"}`
      );
    return;
  }

  const ctx: WebhookLogContext = {
    stripeEventId: event.id,
    stripeEventType: event.type,
  };

  try {
    try {
      await prisma.stripeWebhookEvent.create({
        data: { id: event.id, eventType: event.type },
      });
    } catch (e) {
      if (isUniqueConstraintViolation(e)) {
        logStripeWebhookStructured("info", ctx, {
          msg: "duplicate_delivery_skipped",
        });
        res.json({ received: true, duplicate: true });
        return;
      }
      throw e;
    }

    try {
      await dispatchStripeEvent(ctx, event);
    } catch (handlerErr) {
      await prisma.stripeWebhookEvent
        .delete({ where: { id: event.id } })
        .catch(() => {
          /* best effort: permitir reintento Stripe */
        });
      throw handlerErr;
    }
  } catch (e) {
    logStripeWebhookStructured("error", ctx, {
      msg: "handler_failed",
      error: e instanceof Error ? e.message : String(e),
    });
    notifyBillingAlertHook({
      alert: "stripe_webhook_handler_failed",
      stripeEventId: ctx.stripeEventId,
      stripeEventType: ctx.stripeEventType,
      error: e instanceof Error ? e.message : String(e),
    });
    res.status(500).json({
      error: "Webhook handler error",
      message: e instanceof Error ? e.message : "unknown",
    });
    return;
  }

  logStripeWebhookStructured("info", ctx, { msg: "event_processed_ok" });
  res.json({ received: true });
}
