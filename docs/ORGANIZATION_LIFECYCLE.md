# Ciclo de vida de `Organization`

Referencias al modelo Prisma **`Organization`** (`backend/prisma/schema.prisma`, tabla `organizations`).

---

## Campos relevantes (resumen)

| Campo | Descripción |
|-------|-------------|
| `id` | UUID |
| `name` | Nombre visible |
| `ownerId` | FK → `User.id` (propietario) |
| `planType` | `OrganizationPlanType`: BASIC, PRO, ENTERPRISE |
| `isTrial`, `trialEndsAt` | Legacy; no usar en lógica nueva |
| `stripeCustomerId`, `stripeSubscriptionId`, `stripePriceId` | Integración Stripe |
| `subscriptionStatus` | Estado suscripción (string, Stripe) |
| `currentPeriodEnd` | Fin de periodo actual (timestamp) |
| `createdAt` | Alta |

Relaciones: `OrganizationUser[]`, `Project[]`, `Contract[]`, `Worker[]`, etc.

---

## 1. Creación

**Endpoint:** `POST /organizations`  
**Servicio:** `createOrganization`

1. Valida nombre no vacío.
2. Cuenta orgs donde `ownerId` = usuario y compara con `maxOwnedOrganizations` del **mayor plan** entre orgs que posee (`getHighestPlanAmongOwnedOrganizations` + `getPlanDefinition`).
3. Transacción:
   - `organization.create`: `planType = BASIC`, `isTrial = false`, `trialEndsAt = null`
   - `organizationUser.create`: miembro **owner**

**Respuesta:** objeto organización con `planType`, `isTrial`, `trialEndsAt` (compatibilidad API).

---

## 2. Upgrade (plan comercial)

### Producción

- **Único camino soportado:** Stripe Checkout → webhooks → `prisma.organization.update` en handlers de `stripe.webhook.ts` (`applyActiveSubscription`).
- Sube **`planType`** a PRO o ENTERPRISE según **`STRIPE_PRICE_PRO` / `STRIPE_PRICE_ENTERPRISE`**, rellena IDs Stripe y `subscriptionStatus` / `currentPeriodEnd`.

### Desarrollo / operaciones

- **`POST /organizations/:id/upgrade-plan`** con body `{ planType }` y **`X-Organization-Id`** = `:id`.
- En **production** responde **403** (deshabilitado).
- En no producción: actualiza **`planType`**, `isTrial`, `trialEndsAt` sin tocar Stripe.

---

## 3. Downgrade

No hay endpoint dedicado “bajar plan” fuera de Stripe.

- **Cancelación / estados terminales de suscripción:** `applySubscriptionCanceled` en webhook pone **`planType = BASIC`**, limpia `stripeSubscriptionId`, `stripePriceId`, `currentPeriodEnd`, pone `subscriptionStatus = "canceled"`.
- **Cambio de price / plan** vía portal o nuevas suscripciones: manejado por eventos Stripe (`subscription.updated`, etc.) y `mapPriceIdToPlanType`.

---

## 4. Eliminación

**Endpoint:** `DELETE /organizations/:id`  
**Controlador:** `deleteOrganization`

- Requiere usuario **owner o admin** de la org (`assertOrgAdmin`).
- Ejecuta en contexto de org: borrado de archivos en storage + **`deleteOrganizationWithCascade`** (cascada Prisma según schema: proyectos, trabajadores, etc., según FK `onDelete`).

**Export previo (opcional):** `GET /organizations/:id/export` (mismo `:id`, requiere membresía).

---

## 5. Lectura multi-miembro

**`GET /organizations/me`:** lista orgs del usuario con `planType`, `subscriptionStatus`, `currentPeriodEnd`, etc., desde `getOrganizationsForUser`.

---

## Referencias

| Operación | Archivo principal |
|-----------|---------------------|
| Crear | `organizations.service.ts` |
| Stripe update | `stripe.webhook.ts`, `stripe.service.ts` |
| Upgrade manual | `organizations.controller.ts` → `upgradeOrganizationPlan` |
| Borrar | `organizations.controller.ts` + servicios export/delete |
