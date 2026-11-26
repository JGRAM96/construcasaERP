# Control de acceso: plan, suscripción y permisos

Basado en `Organization`, `OrganizationUser`, middlewares en `backend/src/core` y guards en `planGuard.ts`.

---

## 1. Rol de `Organization.planType`

Enum Prisma: **`OrganizationPlanType`** = `BASIC` | `PRO` | `ENTERPRISE`.

- **`loadOrganizationPlanContext(organizationId)`** lee:
  - `Organization.planType` → `parseOrganizationPlanType` → `planType` / `billingPlanType` en contexto
  - `Organization.subscriptionStatus`, `Organization.currentPeriodEnd` (informativos en API; **no** sustituyen el cálculo de límites)
- **`definition`** = `getPlanDefinition(planType)` → `ORGANIZATION_PLAN_DEFINITIONS[planType]`:
  - `maxProjects`, `maxWorkers`, `maxUsers`, `maxOwnedOrganizations`
  - `financialAccess`, `subcontractAccess`, `globalDashboard`, `contractGeneration`, `alerts`

**Uso de `subscriptionStatus`:** expuesto en `GET /user/plan` como `billing.subscriptionStatus` y `billing.currentPeriodEnd`. **No** hay rama en `plan.service.ts` que baje el plan por `past_due` sin que el webhook haya actualizado `planType`.

---

## 2. BASIC vs “paid” vs trial Stripe

| Concepto | Implementación real |
|----------|---------------------|
| **BASIC** | `planType === BASIC` (por defecto al crear org, o tras `applySubscriptionCanceled` en webhook). |
| **PRO / ENTERPRISE (pagado o trialing)** | `planType` actualizado por webhook según `priceId`; `subscriptionStatus` puede ser `active` o `trialing`. |
| **Columnas `isTrial`, `trialEndsAt`** | Presentes en Prisma pero **marcadas deprecated**; lógica de negocio no las usa. Trial comercial = Stripe (`trialing` + Checkout Enterprise con `trial_period_days`). |

No existe comprobación separada “si trialing entonces límites distintos” en `loadOrganizationPlanContext`: los límites son los del **`planType`** persistido.

---

## 3. Middleware `attachOrganizationId`

**Archivo:** `organization.middleware.ts`

- Exige usuario autenticado.
- Resuelve org por header **`X-Organization-Id`** o query `organizationId`, o primera membresía en **`OrganizationUser`**.
- Comprueba que exista fila **`OrganizationUser`** para `(userId, organizationId)`.
- **Ya no** bloquea por trial interno (no hay respuesta 402 por `isTrial`/`trialEndsAt`).
- Asigna `req.organizationId`, `req.role` y contexto Prisma de organización.

---

## 4. `ensureOrganizationPlan`

**Archivo:** `ensureUserPlan.ts`

- Tras `attachOrganizationId`, carga **`req.organizationPlanContext`** = resultado de **`loadOrganizationPlanContext(organizationId)`**.
- Si la org no existe → **404**.

---

## 5. Plan guards (`planGuard.ts`)

Todos requieren **`ensureOrganizationPlan`** antes en la cadena (salvo anotación explícita en ruta).

| Función | Condición | Respuesta típica |
|---------|-----------|------------------|
| `planGuardContracts` | `definition.contractGeneration` | 403 `Plan insuficiente` |
| `planGuardProjectCapacity` | `usage.projectCount < definition.maxProjects` | 403 `Plan limit reached` |
| `planGuardWorkerCapacity` | `usage.workerCount < definition.maxWorkers` | 403 `Plan limit reached` |
| `planGuardUserCapacity` | `usage.users < definition.maxUsers` | 403 `Plan limit reached` |
| `planGuardFinancialAccess` | `definition.financialAccess` | 403 `Plan insuficiente` |
| `planGuardSubcontractAccess` | `definition.subcontractAccess` | 403 `Plan insuficiente` |
| `planGuardGlobalDashboard` | `definition.globalDashboard` | 403 `Plan insuficiente` |

**Contexto:** `usage` incluye conteos de `Project`, `Worker`, `OrganizationUser` para esa `organizationId`.

**Errores:** cuerpo JSON con `error`: **`Plan limit reached`** o **`Plan insuficiente`** (el frontend puede mapearlos a modal de upgrade).

---

## 6. RBAC (`requirePermission`)

**Archivo:** `requirePermission.ts`

- Tabla **`RolePermission`**: permisos por `role` (normalizado: `owner` → `admin`) y `resource`, con flags `canView`, `canCreate`, etc.
- **`RBAC_ENFORCE === 'true'`** es necesario para **denegar**; si no, el middleware hace `next()` sin comprobar (salvo `RBAC_LOG_ONLY`).

Orden típico: `authenticateUser` → `attachOrganizationId` → [`ensureOrganizationPlan`] → [`requirePermission(...)`] → [`planGuard...`] → handler.

---

## 7. Upgrade manual de plan (no producción)

**`POST /organizations/:id/upgrade-plan`**

- Si **`NODE_ENV === 'production'`** → **403** (forzar Stripe).
- En desarrollo: actualiza **`planType`**, pone `isTrial: false`, `trialEndsAt: null`; **no** escribe campos Stripe.

---

## Resumen

- **Límites y módulos:** solo **`Organization.planType`** + `ORGANIZATION_PLAN_DEFINITIONS`.
- **Estado de facturación:** `subscriptionStatus`, `currentPeriodEnd`, IDs Stripe en **`Organization`**, mantenidos por webhooks.
- **Permisos de rol:** `RolePermission` + env `RBAC_ENFORCE`.
