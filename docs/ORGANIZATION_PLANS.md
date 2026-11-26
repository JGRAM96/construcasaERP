# Planes por organización (SaaS obra)

## Modelo

- Enum Prisma `OrganizationPlanType`: `BASIC`, `PRO`, `ENTERPRISE`.
- Campo canónico: **`Organization.planType`** (no `User.userPlan`).
- Definiciones numéricas y flags: `ORGANIZATION_PLAN_DEFINITIONS` en `backend/src/core/plans/plan.service.ts`.

Cada plan define: `maxProjects`, `maxWorkers`, `maxUsers`, `maxOwnedOrganizations`, `financialAccess`, `subcontractAccess`, `globalDashboard`, `contractGeneration`, `alerts`.

## Middleware

- `ensureOrganizationPlan` (alias `ensureUserPlan`): carga `req.organizationPlanContext` tras `attachOrganizationId`.
- Guards: `planGuardContracts`, capacidad (`planGuardProjectCapacity`, `planGuardWorkerCapacity`, `planGuardUserCapacity`; `planGuardMemberCapacity` es alias deprecado), módulos (`planGuardFinancialAccess`, `planGuardSubcontractAccess`, `planGuardGlobalDashboard`).

## Migración desde FREE/PLUS/PREMIUM

La migración SQL mapea `FREE→BASIC`, `PLUS→PRO`, `PREMIUM→ENTERPRISE`. La tabla `user_plans` se mantiene por compatibilidad en BD pero los guards ya no la usan.

## API `GET /user/plan`

Requiere `X-Organization-Id` y devuelve límites/uso de la organización activa, más objeto **`billing`** (`subscriptionStatus`, `currentPeriodEnd`) sincronizado desde Stripe vía webhooks.

## Facturación y periodos de prueba (Stripe)

- **Fuente de verdad:** Stripe Checkout + webhooks actualizan `planType`, `subscriptionStatus`, `currentPeriodEnd`, IDs de cliente/suscripción/precio.
- Los campos `isTrial` y `trialEndsAt` en BD están **deprecated** (no se usan en lógica de plan ni bloqueos HTTP).
- Periodos de prueba comerciales se gestionan en Stripe (p. ej. suscripción en estado `trialing`).
