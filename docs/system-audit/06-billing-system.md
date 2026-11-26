# 06 — Planes y billing (Stripe)

**Última revisión contra código:** abril 2026 (`stripe.service.ts`, `billing.routes.ts`, `billing.controller.ts`, `ensureActiveSubscription.ts`, `stripe.webhook.ts`)

## Registro de discrepancias (auditoría)

| Qué decía la versión anterior | Qué hace el código | Riesgo |
|------------------------------|-------------------|--------|
| 402 en escrituras solo para roles “admin de cuenta” | **`ensureActiveSubscription` no usa `req.role`.** Si no hay acceso (`hasSubscriptionAccess`), cualquier **POST/PUT/PATCH/DELETE** fuera de allowlist y fuera de bypass de billing devuelve **402** (no solo admins). | Alto (descripción anterior incorrecta) |
| Cliente Stripe “según doc” sin matizar | `stripe.service.ts` lanza **al cargar el módulo** si falta `STRIPE_SECRET_KEY`. | Medio (fallo de arranque en lugar de lazy) |

---

## Rutas (`billing.routes.ts`)

| Método | Ruta | Middlewares |
|--------|------|-------------|
| GET | `/billing/confirm-session` | `authenticateUser`, `attachOrganizationId` — **sin** `ensureOrganizationPlan` |
| POST | `/billing/create-checkout-session` | `authenticateUser`, `attachOrganizationId`, `ensureOrganizationPlan` |
| POST | `/billing/create-portal-session` | idem |
| POST | `/billing/update-subscription` | idem |

## Uso de Stripe

- Cliente: `backend/src/modules/billing/stripe.service.ts` — fallo en import si no hay `STRIPE_SECRET_KEY`.
- Checkout / portal / actualización: handlers en `billing.controller.ts`; el handler de checkout comprueba rol admin de cuenta además del contexto de plan.
- **Webhook:** `POST /billing/webhook` en `createApp.ts` **antes** de `express.json`, `express.raw({ type: "application/json" })`.

## `subscriptionStatus`

- Persistido en `Organization.subscriptionStatus`; actualizado desde `stripe.webhook.ts` y flujos relacionados.

## Acceso a la plataforma (`ensureActiveSubscription`)

Definición de “tiene acceso” (`hasSubscriptionAccess` / uso equivalente):

- Si hay **suscripción Stripe vinculada** en contexto de plan: `subscriptionStatus` debe ser `active` o `trialing`.
- Si **no** hay suscripción Stripe vinculada: se considera acceso si **`trialEndsAt` > ahora** (trial interno).

### Comportamiento cuando **no** hay acceso

- **`OPTIONS`:** pasa.
- **Rutas bajo `/billing/`:** bypass (no bloquear checkout).
- **Allowlist:** p. ej. `GET /organizations/me`, `POST /billing/create-checkout-session`, `GET /user/plan` (lista exacta en código).
- **Si hay acceso:** `next()`.
- **Si no hay acceso:**
  - **`GET`/`HEAD`:** en general **lectura permitida**, excepto rutas consideradas “de alto valor” (`isGetHeadValueBlockedPath`: exportaciones, descargas PDF, signed URLs, `/legal/variables` exacto, etc.) → **402**.
  - **Otros métodos:** **402** con `SUBSCRIPTION_REQUIRED`, `readOnly: true`, etc.

**Importante:** Esta capa **no** distingue residente/compras/admin para el 402 genérico en escrituras.

## Roles vs billing (handlers)

- **`createCheckoutSessionHandler`** (y flujos similares de facturación): el controlador comprueba **`isAccountAdminRole(req.role)`** — solo owner/admin pueden iniciar checkout/portal según implementación actual.
- Las rutas **no** usan `requirePermission('billing')`; la política está en el handler + membresía org.

## `ensureOrganizationPlan`

- Carga `req.organizationPlanContext` (plan + uso + datos Stripe reflejados en servicio de plan).
- Debe ejecutarse antes de `ensureActiveSubscription` en rutas que encadenan ambos.

## Variables de entorno (billing)

- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `FRONTEND_URL`
- Mapeo de precios: `STRIPE_PRICE_BASIC`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_ENTERPRISE` (según uso en webhook/servicio)
- Opcionales: `STRIPE_SET_PENDING_REVIEW_ON_UNKNOWN_PRICE`, `STRIPE_BILLING_ALERT_WEBHOOK_URL`, etc.

## Frontend

- Componentes de banner/modales de solo lectura deben alinearse con respuestas **402** y rutas GET permitidas vs bloqueadas; revisión puntual recomendada ante cambios en `ensureActiveSubscription`.
