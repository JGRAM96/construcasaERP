# Integración Stripe

Basado en `backend/src/modules/billing/stripe.service.ts`, `billing.controller.ts`, `stripe.webhook.ts`, `billing.routes.ts`, `backend/src/app.ts` y `backend/.env.example`.

## Flujo Checkout

1. Cliente autenticado llama **`POST /billing/create-checkout-session`** (router `billingRoutes`; **no** incluye el webhook).
2. Middlewares: **`authenticateUser`** → **`attachOrganizationId`** → **`ensureOrganizationPlan`** → **`createCheckoutSessionHandler`**.
3. Body JSON: **`{ "priceId": "<stripe_price_id>" }`** (string obligatorio).
4. El handler resuelve email (JWT o **`prisma.user.findUnique`**).
5. **`createCheckoutSession`** (`stripe.service.ts`):
   - Crea sesión **`mode: 'subscription'`** con **`line_items: [{ price: priceId, quantity: 1 }]`** → debe ser un **Price ID** (`price_…`), no un Product ID (`prod_…`).
   - **`metadata.organizationId`** en la sesión; **`subscription_data.metadata.organizationId`** (y en Enterprise también `trial_period_days`).
   - **`success_url`**: `${FRONTEND_URL}/billing/success`
   - **`cancel_url`**: `${FRONTEND_URL}/config`
5. Respuesta: **`{ url }`** → el frontend redirige al usuario a Stripe.

## Webhook

- Ruta montada **directamente** en **`app`**: **`POST /billing/webhook`**.
- **Antes** de **`express.json`**: body **`express.raw({ type: 'application/json' })`** (necesario para verificar firma).
- Header **`stripe-signature`** + **`STRIPE_WEBHOOK_SECRET`** → **`stripe.webhooks.constructEvent`**.

### Eventos manejados

| Evento | Acción |
|--------|--------|
| `checkout.session.completed` | Lee `metadata.organizationId`, recupera suscripción, **`applyActiveSubscription`** |
| `invoice.paid` | Resuelve suscripción desde factura, mismo **`applyActiveSubscription`** |
| `customer.subscription.updated` | Actualiza plan/estado o **`applySubscriptionCanceled`** si aplica |
| `customer.subscription.deleted` | **`applySubscriptionCanceled`** |

### Persistencia en BD (`Organization`)

**`applyActiveSubscription`** (`stripe.webhook.ts`) actualiza:

- **`planType`**: vía **`mapPriceIdToPlanType(priceId)`** (env `STRIPE_PRICE_PRO` / `STRIPE_PRICE_ENTERPRISE`)
- **`stripeCustomerId`**, **`stripeSubscriptionId`**, **`stripePriceId`**
- **`subscriptionStatus`**: `subscription.status` (Stripe)
- **`currentPeriodEnd`**: desde ítem de suscripción / fallback legacy
- **`isTrial`**, **`trialEndsAt`**: se ponen a `false` / `null` en activación (columnas marcadas deprecated en schema para lógica nueva; trial comercial vive en Stripe)

**`applySubscriptionCanceled`**: **`planType = BASIC`**, limpia suscripción/precio/periodo, **`subscriptionStatus: 'canceled'`**.

## Variables de entorno (backend)

| Variable | Uso |
|----------|-----|
| **`STRIPE_SECRET_KEY`** | Cliente Stripe; **obligatoria** — `stripe.service.ts` lanza si falta al cargar el módulo. |
| **`STRIPE_WEBHOOK_SECRET`** | Verificación de firma del webhook; sin ella el handler responde 503. |
| **`STRIPE_PRICE_PRO`** | Mapeo precio → plan **PRO** en webhooks. |
| **`STRIPE_PRICE_ENTERPRISE`** | Mapeo precio → **ENTERPRISE**; si el `priceId` del Checkout coincide, se añade **14 días** de prueba en `subscription_data`. |
| **`FRONTEND_URL`** | URLs de éxito/cancel de Checkout. |

`.env.example` comenta también **`STRIPE_PRICE_BASIC`** (no usado en el mapeo actual del webhook).

## Frontend

- **`NEXT_PUBLIC_STRIPE_PRICE_PRO`**, **`NEXT_PUBLIC_STRIPE_PRICE_ENTERPRISE`** (`frontend/.env.local.example`): deben ser **Price IDs** y **coincidir** con las variables del backend para que el plan en BD coincida tras el webhook.

## Trial (14 días)

- Solo en código cuando **`trim(priceId) === trim(STRIPE_PRICE_ENTERPRISE)`** en **`createCheckoutSession`**: se envía **`trial_period_days: 14`** en **`subscription_data`**.
- Otros precios: suscripción sin ese trial en la definición de Checkout (comportamiento Stripe por defecto).

## Riesgos / problemas detectados en código

1. **`mapPriceIdToPlanType`**: si el `priceId` **no** coincide con PRO ni ENTERPRISE configurados, devuelve **`PRO` por defecto** → riesgo de desalinear facturación real y plan en BD.
2. **Live vs test**: mezclar claves `sk_live_` / `sk_test_` y endpoints de webhook con el entorno incorrecto provoca eventos que no actualizan la org esperada.
3. **Product ID vs Price ID**: Checkout usa **`line_items[].price`**; enviar `prod_…` en lugar de `price_…` falla en Stripe API.
4. **Dependencia async**: hasta que los webhooks procesen, la org puede seguir en **BASIC** en BD aunque el pago en Stripe esté correcto (comportamiento esperado si no hay otro canal de confirmación).

## Referencias internas

- `docs/BILLING_FLOW.md`, `docs/ORGANIZATION_LIFECYCLE.md`, `docs/AUDIT_REPORT.md` (hallazgos adicionales, p. ej. endpoints de upgrade manual en no-producción).
