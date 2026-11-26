# 05 — Sistema de organizaciones

**Última revisión contra código:** abril 2026

## Registro de discrepancias (auditoría)

| Qué decía la versión anterior | Qué hace el código | Riesgo |
|------------------------------|-------------------|--------|
| Resumen solo de creación e identidad | Rutas HTTP en `organizations.routes.ts` / `organizationById.routes.ts` tienen cadenas distintas (p. ej. `POST /` sin `attachOrganizationId`; export con plan+suscripción). | Bajo |

---

## Creación de organización

1. **Automática (primer acceso):** `ensureDefaultOrganizationForUser` en `organization.middleware.ts` si el usuario no tiene membresías en `OrganizationUser`:
   - Crea `Organization` con nombre derivado del email, `ownerId`, `planType` BASIC, membresía `role: owner`.
   - Ejecuta dentro de `runWithBypassOrganizationScope` + transacción Prisma.

2. **Manual:** `POST /organizations` (`createOrganization` en controller) — en rutas actuales solo **`authenticateUser`** (sin org previa en middleware estándar; el handler usa usuario para crear org nueva).

3. **Invitaciones / usuarios:** routers bajo `/organization` (véase `organization.users.routes.ts`, `invitations.routes.ts`).

## Relación User ↔ Organization

- Tabla **`OrganizationUser`**: `organizationId`, `userId`, `role` (string: `owner`, `admin`, `residente`, `compras`, `member`, etc.).
- **Unique** `(organizationId, userId)`.

## Roles

- **`accountRole.ts`**: `isAccountAdminRole` (owner/admin), `isOperationalRole`, etc.
- Usados en **gates de negocio** concretos (p. ej. algunos handlers de **billing** comprueban admin para checkout).
- Permisos granulares en **`RolePermission`** (solo efectivos en rutas con `requirePermission` y `RBAC_ENFORCE=true`).

## `organizationId` en requests

1. **Header:** `X-Organization-Id` (Express normaliza; también query `organizationId`).
2. **`assertOrganizationAccess`** cuando el header/query es explícito.
3. **Contexto Prisma:** `continueWithOrganizationContextForRequest` mantiene ALS en todo el ciclo de respuesta.

## Modelo `Organization` (campos relevantes)

- `ownerId` → `User`
- `planType`: enum `OrganizationPlanType` (BASIC, PRO, ENTERPRISE)
- Stripe: `stripeCustomerId`, `stripeSubscriptionId`, `stripePriceId`, `subscriptionStatus`, `currentPeriodEnd`
- `billingPendingReview`: price id no mapeado en webhook
- `onboardingCompleted`
- Campos trial (`isTrial`, `trialEndsAt`): marcados deprecated en schema; lógica de acceso mezcla Stripe + trial local — ver `06-billing-system.md`

## Rutas destacadas (`organizations.routes.ts`)

| Método | Ruta | Cadena típica |
|--------|------|----------------|
| POST | `/organizations` | `authenticateUser` |
| GET | `/organizations/me` | `authenticateUser` |
| PATCH | `/organizations/:id/complete-onboarding` | `authenticateUser`, `attachOrganizationId` |
| POST | `/organizations/:id/upgrade-plan` | `authenticateUser`, `attachOrganizationId` |
| GET | `/organizations/:id/export` | `authenticateUser`, `attachOrganizationId`, `ensureOrganizationPlan`, `ensureActiveSubscription` |
| DELETE | `/organizations/:id` | `authenticateUser` |

Rutas duplicadas o relacionadas bajo `/organization/:id` aparecen en `organizationById.routes.ts` (revisar archivo para lista exacta).
