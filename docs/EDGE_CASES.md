# Casos límite: onboarding, facturación y multi-org

Comportamiento **real** del código backend (`backend/src`) frente a situaciones ambiguas.

---

## 1. Usuario sin organización

**`attachOrganizationId`:**

- Si no hay `X-Organization-Id` / query, busca **primera** fila en **`OrganizationUser`** para `userId`.
- Si **no** hay ninguna membresía → **403** `"Debes pertenecer a una organización..."`.
- No se crea org automáticamente; el usuario debe **`POST /organizations`** o aceptar invitación (flujo `OrganizationInvitation` / registro en org existente, según implementación de invitaciones).

**`ensureOrganizationPlan`:** si no hay `req.organizationId` → **400** (no llega a cargar plan).

---

## 2. Pago fallido (Stripe)

- **`invoice.paid`** no se dispara si el cobro no se completa.
- Suscripción puede pasar a **`past_due`** u otros estados: en **`customer.subscription.updated`**, si el estado **no** es `active` ni `trialing` y **no** es uno de los que disparan cancelación (`canceled`, `unpaid`, `incomplete_expired`), el código **solo** actualiza **`subscriptionStatus`** y **`currentPeriodEnd`** en `Organization`, **sin** cambiar `planType` en esa rama intermedia.
- Si Stripe marca cancelación/unpaid según reglas del handler → **`applySubscriptionCanceled`** → **`planType = BASIC`**.

**Implicación:** puede existir desfase temporal entre estado de pago y `planType` hasta que llegue el siguiente evento o se procese cancelación.

---

## 3. Webhook retrasado o fallido

- El Checkout redirige al **`success_url`** aunque el procesamiento del webhook sea asíncrono.
- Si el webhook falla (5xx), Stripe **reintenta** según su política.
- Hasta que **`checkout.session.completed`** / **`invoice.paid`** / **`subscription.updated`** ejecuten `applyActiveSubscription`, la org puede seguir en **BASIC** en BD aunque el pago en Stripe esté ok.
- **Mitigación operativa:** monitorizar logs `[stripe webhook]`, Dashboard de Stripe (eventos fallidos), y no confiar solo en la pantalla de éxito del frontend.

---

## 4. Múltiples organizaciones

- Un **`User`** puede tener varias filas en **`OrganizationUser`** (una por org).
- **`attachOrganizationId`** usa header **`X-Organization-Id`** si viene; si no, **siempre la primera membresía** devuelta por Prisma (orden no garantizado como “preferida” salvo que el cliente envíe header).
- **Crear otra org:** limitado por **`maxOwnedOrganizations`** del plan más alto entre orgs **poseídas** (`ownerId` = usuario).
- **Plan por org:** cada fila **`Organization`** tiene su propio **`planType`** y campos Stripe; no hay plan “global por usuario” en el modelo actual (la tabla legada `UserPlan` está deprecated).

---

## 5. Metadata ausente en webhook

- Si **`organizationId`** no está en metadata de sesión/suscripción, los handlers **hacen return** tras `console.warn` → **ningún** `organization.update`.  
- El pago en Stripe puede existir sin vínculo en BD hasta corrección manual o nuevo Checkout con metadata correcto.

---

## 6. Price id desconocido en webhook

**`mapPriceIdToPlanType`:** si no coincide `STRIPE_PRICE_PRO` ni `STRIPE_PRICE_ENTERPRISE`, asigna **PRO** por defecto. Conviene alinear precios en Dashboard con env.

---

## 7. Upgrade manual en producción

**`POST /organizations/:id/upgrade-plan`** → **403** en producción para evitar bypass de facturación.

---

## 8. RBAC desactivado

Si **`RBAC_ENFORCE`** no es **`true`**, **`requirePermission`** no bloquea; el control queda en **plan guards** y **membresía** (`attachOrganizationId`).

---

## Referencias rápidas

| Tema | Dónde mirar |
|------|-------------|
| Org sin membresía | `organization.middleware.ts` |
| Webhook | `stripe.webhook.ts` |
| Plan | `plan.service.ts`, `planGuard.ts` |
| Múltiples orgs | `OrganizationUser`, `getHighestPlanAmongOwnedOrganizations` |
