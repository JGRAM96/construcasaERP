# Flujo de onboarding (registro → organización → facturación → app)

Documentación alineada con el backend Express (`backend/src`) y el frontend Next.js (`frontend/`). Campos de organización según modelo Prisma `Organization`.

---

## 1. Registro (signup)

1. El usuario se registra en **Supabase Auth** (frontend: flujo típico `/register` → `supabase.auth.signUp`).
2. Tras sesión válida, el backend identifica al usuario con **`authenticateUser`**: valida `Authorization: Bearer <JWT>` y asigna `req.user` (id de `User` en BD).

**Sin organización aún:** muchas rutas exigen **`attachOrganizationId`**, que resuelve `X-Organization-Id` o la **primera** fila en `OrganizationUser` para ese `userId`. Si no hay membresía, responde **403** con mensaje de que debe pertenecer a una organización.

---

## 2. Creación de organización

**Endpoint:** `POST /organizations` (solo `authenticateUser`, sin `attachOrganizationId` previo).

**Servicio:** `createOrganization` en `organizations.service.ts`:

- Crea fila en `organizations` con:
  - `name`, `ownerId` = usuario actual
  - `planType` = **`BASIC`** (`OrganizationPlanType.BASIC`)
  - `isTrial` = **false**, `trialEndsAt` = **null** (columnas legacy; no hay trial interno)
- Crea `OrganizationUser` (owner → rol **`owner`**).

**Límite de orgs propias:** `getHighestPlanAmongOwnedOrganizations` + `maxOwnedOrganizations` del plan efectivo (`ORGANIZATION_PLAN_DEFINITIONS`). Si el usuario ya posee el máximo permitido, **400** `Limit exceeded`.

---

## 3. “Selección de plan” en la práctica

No hay paso obligatorio de “elegir plan” en el signup. El plan comercial se define así:

| Camino | Resultado en BD |
|--------|------------------|
| **Solo org nueva** | `Organization.planType` = **BASIC** hasta que cambie por Stripe o (solo no prod) upgrade manual. |
| **PAID (PRO / ENTERPRISE)** | Tras **Stripe Checkout** + **webhooks**, se actualiza `planType`, `stripeCustomerId`, `stripeSubscriptionId`, `stripePriceId`, `subscriptionStatus`, `currentPeriodEnd` (ver `BILLING_FLOW.md`). |
| **TRIAL (Enterprise en Stripe)** | Si el Checkout usa el **price id** de Enterprise (`STRIPE_PRICE_ENTERPRISE`), `createCheckoutSession` envía `subscription_data.trial_period_days: 14`. La suscripción en Stripe puede estar en estado **`trialing`**; el webhook aplica el mismo `applyActiveSubscription` que en `active`, mapeando **price → `planType`** (ENTERPRISE). |

**Frontend:** `/config/billing` llama `POST /billing/create-checkout-session` con `priceId` (env `NEXT_PUBLIC_STRIPE_PRICE_PRO` / `NEXT_PUBLIC_STRIPE_PRICE_ENTERPRISE`).

---

## 4. Flujos por tipo (resumen)

### BASIC (Arranque)

- Org creada con `planType = BASIC` o downgrade vía webhook a BASIC.
- Límites y flags: `ORGANIZATION_PLAN_DEFINITIONS[BASIC]` en `plan.service.ts` (obras, trabajadores, usuarios, `contractGeneration`, `financialAccess`, etc.).
- Sin suscripción Stripe: `stripeCustomerId`, `stripeSubscriptionId`, `stripePriceId`, `subscriptionStatus`, `currentPeriodEnd` suelen ser **null**.

### TRIAL (solo Enterprise vía Stripe)

- No existe “trial interno” en columnas de negocio: `isTrial` / `trialEndsAt` están **deprecated** en esquema.
- Trial comercial = suscripción Stripe con **`trial_period_days`** en Checkout **solo** si `priceId === STRIPE_PRICE_ENTERPRISE`.
- Estado Stripe típico: **`trialing`** hasta que empiece facturación; webhook sincroniza `subscriptionStatus` y `planType` según precio.

### PAID (PRO / ENTERPRISE)

- Tras pago / suscripción activa, **`planType`** es **PRO** o **ENTERPRISE** según mapeo `STRIPE_PRICE_PRO` / `STRIPE_PRICE_ENTERPRISE` en `stripe.webhook.ts` (`mapPriceIdToPlanType`).
- `subscriptionStatus` refleja estado de la suscripción (p. ej. `active`).

---

## 5. Dashboard

- Con sesión y al menos una org, el usuario entra al layout de app (`/(app)`).
- El cliente envía **`X-Organization-Id`** en las peticiones que lo requieren (o el backend usa la primera membresía).
- **`GET /user/plan`** (con `attachOrganizationId` + `ensureOrganizationPlan`) devuelve límites, uso y objeto **`billing`** (`subscriptionStatus`, `currentPeriodEnd`) desde `loadOrganizationPlanContext`.

---

## Referencias de código

| Pieza | Ubicación |
|-------|-----------|
| Crear org | `POST /organizations` → `createOrganization` |
| Checkout | `POST /billing/create-checkout-session` → `stripe.service.ts` |
| Contexto de plan | `loadOrganizationPlanContext` → `plan.service.ts` |
| Enum plan | `OrganizationPlanType` en `prisma/schema.prisma` |
