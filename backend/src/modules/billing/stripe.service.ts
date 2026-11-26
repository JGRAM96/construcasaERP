/**
 * Cliente Stripe y Checkout para suscripciones por organización.
 * Requiere STRIPE_SECRET_KEY y FRONTEND_URL en entorno.
 */

import Stripe from "stripe";

if (!process.env.STRIPE_SECRET_KEY) {
  throw new Error("STRIPE_SECRET_KEY no configurado en entorno");
}

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: "2024-04-10" as Stripe.StripeConfig["apiVersion"],
});

const STRIPE_TRIAL_DAYS_MAX = 730;

export type CreateCheckoutSessionParams = {
  organizationId: string;
  priceId: string;
  userEmail: string;
  /** Si > 0, período de prueba en la suscripción (cualquier plan). */
  trialDays?: number;
};

/**
 * Crea una sesión de Checkout en modo suscripción y devuelve la URL de redirección.
 */
export async function createCheckoutSession({
  organizationId,
  priceId,
  userEmail,
  trialDays,
}: CreateCheckoutSessionParams): Promise<string | null> {
  const trimmedPrice = priceId.trim();

  const subscription_data: Stripe.Checkout.SessionCreateParams.SubscriptionData =
    {
      metadata: {
        organizationId,
      },
    };

  if (typeof trialDays === "number" && Number.isFinite(trialDays) && trialDays > 0) {
    const days = Math.min(Math.max(1, Math.floor(trialDays)), STRIPE_TRIAL_DAYS_MAX);
    subscription_data.trial_period_days = days;
  }

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["card"],
    customer_email: userEmail,
    allow_promotion_codes: true,
    line_items: [
      {
        price: trimmedPrice,
        quantity: 1,
      },
    ],
    success_url: `${process.env.FRONTEND_URL}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.FRONTEND_URL}/config`,
    metadata: {
      organizationId,
    },
    /** Propaga organizationId a la Subscription (invoice / subscription.* events). */
    subscription_data,
  });

  return session.url;
}

/**
 * Sesión del Customer Billing Portal (cancelar, método de pago, facturas).
 * Requiere que el portal esté activado en Stripe Dashboard.
 */
export async function createCustomerPortalSession(
  customerId: string
): Promise<string | null> {
  const base =
    process.env.APP_URL?.trim() ||
    process.env.FRONTEND_URL?.trim() ||
    "";
  const returnUrl = `${base.replace(/\/$/, "")}/config/billing`;

  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl,
  });

  return session.url;
}

/**
 * Selección determinista del ítem principal (misma lógica que `getPrimarySubscriptionItem`
 * en `stripe.webhook.ts`; mantener alineado si se cambia allí).
 */
export function getPrimarySubscriptionItem(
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

/**
 * Cambia el price de la suscripción existente (mismo subscription id en Stripe).
 * Prorrateo según configuración de la cuenta.
 */
export async function updateSubscriptionPlan(
  subscriptionId: string,
  newPriceId: string
): Promise<Stripe.Subscription> {
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const primary = getPrimarySubscriptionItem(subscription);
  if (!primary?.id) {
    throw new Error(
      "No se pudo determinar el ítem de plan en la suscripción (sin ítem principal)"
    );
  }

  return stripe.subscriptions.update(subscriptionId, {
    items: [
      {
        id: primary.id,
        price: newPriceId.trim(),
      },
    ],
    proration_behavior: "create_prorations",
  });
}

/**
 * Requiere `items.data.price` expandido al recuperar la suscripción si `price` era solo id.
 * Si no puede determinarse, devuelve null.
 */
export function getSubscriptionPrimaryBillingInterval(
  subscription: Stripe.Subscription
): "month" | "year" | null {
  const item = getPrimarySubscriptionItem(subscription);
  if (!item) return null;
  const p = item.price;
  if (typeof p === "string") return null;
  if (
    !p ||
    typeof p !== "object" ||
    !("recurring" in p) ||
    !(p as Stripe.Price).recurring
  ) {
    return null;
  }
  const int = (p as Stripe.Price).recurring?.interval;
  if (int === "year") return "year";
  if (int === "month") return "month";
  return null;
}
