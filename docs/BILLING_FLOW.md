# Facturación Stripe (checkout → webhook → `Organization`)

Fuente de verdad de plan pagado y datos de facturación: **webhooks** + campos en **`Organization`** (no confiar en el frontend).

---

## Variables de entorno relevantes

| Variable | Uso |
|----------|-----|
| `STRIPE_SECRET_KEY` | Cliente Stripe; obligatorio al cargar `stripe.service.ts` (falla al arrancar si falta). |
| `STRIPE_WEBHOOK_SECRET` | Verificación de firma en `POST /billing/webhook`. |
| `STRIPE_PRICE_PRO` | Mapeo webhook: price id → `OrganizationPlanType.PRO`. |
| `STRIPE_PRICE_ENTERPRISE` | Mapeo webhook + **trial 14 días** en Checkout si el `priceId` coincide. |
| `FRONTEND_URL` | `success_url` / `cancel_url` de Checkout. |

---

## 1. Checkout (`createCheckoutSession`)

**Archivo:** `backend/src/modules/billing/stripe.service.ts`

- `stripe.checkout.sessions.create` con `mode: "subscription"`.
- `metadata.organizationId` en la **sesión**.
- **`subscription_data`**:
  - Siempre incluye `metadata: { organizationId }` (para eventos `invoice.*` y `customer.subscription.*`).
  - Si `priceId` (trim) === `STRIPE_PRICE_ENTERPRISE` (trim): además **`trial_period_days: 14`** (solo Enterprise).
- Respuesta al cliente: `{ url }` desde `billing.controller.ts`.

**Ruta:** `POST /billing/create-checkout-session`  
**Middlewares:** `authenticateUser` → `attachOrganizationId` → `ensureOrganizationPlan`.

---

## 2. Webhook HTTP

**Ruta:** `POST /billing/webhook`  
**Body:** **raw** JSON (`express.raw({ type: "application/json" })`) **antes** de `express.json()` en `app.ts`.  
**Validación:** `stripe.webhooks.constructEvent(payload, sig, STRIPE_WEBHOOK_SECRET)`.

**Eventos manejados:**

| Evento | Acción |
|--------|--------|
| `checkout.session.completed` | Lee `metadata.organizationId` de la sesión; obtiene `subscription` y `customer`; `subscriptions.retrieve`; `applyActiveSubscription`. |
| `invoice.paid` | Resuelve suscripción desde factura (`parent.subscription_details` o legado); `organizationId` desde **`subscription.metadata`**; `applyActiveSubscription`. |
| `customer.subscription.updated` | `organizationId` desde **`sub.metadata`**; ver estados abajo. |
| `customer.subscription.deleted` | `applySubscriptionCanceled`. |

---

## 3. Actualización Prisma (`applyActiveSubscription`)

**Tabla:** `organizations` (`Organization`)

Campos escritos (entre otros):

| Campo Prisma | Origen |
|--------------|--------|
| `planType` | `mapPriceIdToPlanType(priceId)` → **PRO**, **ENTERPRISE** o **PRO por defecto** si no coincide ningún env. |
| `isTrial` | `false` |
| `trialEndsAt` | `null` |
| `stripeCustomerId` | ID cliente Stripe |
| `stripeSubscriptionId` | ID suscripción |
| `stripePriceId` | Price id del ítem |
| `subscriptionStatus` | `subscription.status` (string Stripe) |
| `currentPeriodEnd` | Desde ítem de suscripción (`current_period_end` en API reciente) |

---

## 4. Cancelación (`applySubscriptionCanceled`)

- `planType` → **`BASIC`**
- `subscriptionStatus` → **`"canceled"`**
- `stripeSubscriptionId`, `stripePriceId`, `currentPeriodEnd` → **null**  
- No borra `stripeCustomerId` en el código actual del handler de cancelación.

---

## 5. `subscriptionStatus` (significados)

El valor se persiste como **string** tal como envía Stripe en `Subscription.status`. Ejemplos documentados por Stripe:

| Valor (ejemplos) | Interpretación en producto |
|------------------|----------------------------|
| `trialing` | Periodo de prueba de la suscripción (p. ej. Enterprise 14 días). |
| `active` | Suscripción cobrable / vigente. |
| `past_due` | Pago fallido; reintentos según Stripe. |
| `canceled` | Suscripción terminada (también se escribe al “bajar” a BASIC en cancelación). |
| `unpaid` / `incomplete_expired` | Tratados en `subscription.updated` como cancelación lógica → `applySubscriptionCanceled`. |

**Nota:** `loadOrganizationPlanContext` **no** cambia `planType` según `subscriptionStatus`; el plan efectivo para límites viene de **`planType`** en BD. Los estados intermedios en `subscription.updated` pueden solo actualizar `subscriptionStatus` y `currentPeriodEnd` sin tocar `planType` (ver rama final del handler).

---

## 6. Mapeo `priceId` → `planType`

**Función:** `mapPriceIdToPlanType` en `stripe.webhook.ts`

- Si `priceId === process.env.STRIPE_PRICE_ENTERPRISE` → **ENTERPRISE**
- Else si `priceId === process.env.STRIPE_PRICE_PRO` → **PRO**
- Else → **PRO** (fallback; revisar configuración si un price no coincide)

**Requisito:** Los price ids del Dashboard deben coincidir exactamente con las variables de entorno del servidor.

---

## 7. Resolución de `organizationId` en webhooks

- **Checkout session:** `session.metadata.organizationId`
- **Suscripción / factura:** `subscription.metadata.organizationId` (poblado por `subscription_data.metadata` en Checkout y por metadatos en la suscripción creada)

Si falta metadata, el handler **registra warning** y **no** actualiza (evita asignar plan a org incorrecta).
