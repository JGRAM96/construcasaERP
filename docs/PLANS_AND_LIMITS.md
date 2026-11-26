# Planes y límites (organización)

Fuente de verdad de **definición de plan y conteos**: `backend/src/core/plans/plan.service.ts`.  
Guards: `backend/src/core/plans/planGuard.ts`.  
Carga de contexto en request: `backend/src/core/plans/ensureUserPlan.ts` → **`ensureOrganizationPlan`**.

## Planes (enum Prisma `OrganizationPlanType`)

| Nombre comercial | Enum |
|------------------|------|
| Arranque | `BASIC` |
| Crecimiento | `PRO` |
| Empresa | `ENTERPRISE` |

Valores legacy en BD/texto (`FREE`/`PLUS`/`PREMIUM`) se normalizan con **`parseOrganizationPlanType`**.

## Tabla de límites y flags (`ORGANIZATION_PLAN_DEFINITIONS`)

Valores exactos del código:

| Campo | BASIC | PRO | ENTERPRISE |
|-------|-------|-----|------------|
| **maxProjects** | 2 | 3 | 10 |
| **maxWorkers** | 20 | 70 | 200 |
| **maxUsers** | 2 | 4 | 10 |
| **maxOwnedOrganizations** | 1 | 3 | 999 |
| **contractGeneration** | false | true | true |
| **financialAccess** | false | true | true |
| **alerts** | false | true | true |
| **subcontractAccess** | true | true | true |
| **globalDashboard** | false | true | true |

**Nota `subcontractAccess`:** en el código, **BASIC tiene `subcontractAccess: true`**. Los mensajes de algunos guards mencionan “PRO o ENTERPRISE” pero la comprobación es el **booleano** del plan.

**Nota `alerts`:** existe en **`PlanDefinition`**; **no** hay un `planGuardAlerts` en `planGuard.ts`. Las alertas de residente/estimaciones pueden usarse en flujos sin un guard dedicado a este flag (revisar rutas concretas).

## Cómo se calcula **usage** (`loadOrganizationPlanContext`)

Para la `organizationId` dada, en paralelo:

- **`projectCount`**: `prisma.project.count({ where: { organizationId } })`
- **`workerCount`**: `prisma.worker.count({ where: { organizationId } })`
- **`memberCount` / `users`**: `prisma.organizationUser.count({ where: { organizationId } })`

El contexto también incluye **`subscriptionStatus`** y **`currentPeriodEnd`** leídos de **`Organization`** (sincronizados por Stripe webhooks). Los guards de plan listados abajo **no** validan por defecto que la suscripción esté `active`; usan **`planType`** + definición.

## Guards (Express)

Requieren **`req.organizationPlanContext`** → **`ensureOrganizationPlan`** antes en la cadena.

| Guard | Comportamiento |
|-------|----------------|
| **`planGuardContracts`** | `definition.contractGeneration` debe ser true (403 si no). Usado en contratos, legal, quick-contract, parte de nómina. |
| **`planGuardQuickContract`** | Alias de **`planGuardContracts`**. |
| **`planGuardProjectCapacity`** | `usage.projectCount < definition.maxProjects` antes de crear obra. |
| **`planGuardWorkerCapacity`** | `usage.workerCount < definition.maxWorkers`. |
| **`planGuardUserCapacity`** | `usage.users < definition.maxUsers` (invitaciones / añadir miembros). |
| **`planGuardMemberCapacity`** | Deprecado; alias de **`planGuardUserCapacity`**. |
| **`planGuardFinancialAccess`** | `definition.financialAccess` (costos de proyecto, reportes financieros, etc.). |
| **`planGuardSubcontractAccess`** | `definition.subcontractAccess`. |
| **`planGuardGlobalDashboard`** | `definition.globalDashboard` (reportes/tablers globales). |

## Límite al crear organizaciones (no es un `planGuard`)

**`createOrganization`** (`organizations.service.ts`): cuenta orgs con `ownerId` y compara con **`getPlanDefinition(getHighestPlanAmongOwnedOrganizations(userId)).maxOwnedOrganizations`**.

## Política explícita sin guard de plan

**`material-orders`**: el archivo de rutas documenta que **no** se encadenan `ensureOrganizationPlan` / guards financieros para pedidos/catálogo en ese módulo (revisar comentario en `orders.routes.ts`).
