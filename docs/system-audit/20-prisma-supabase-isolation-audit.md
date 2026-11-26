# Auditoría Prisma + Supabase — aislamiento multi-tenant

**Objetivo:** Describir cómo el cliente Prisma interactúa con la base (PostgreSQL en Supabase), qué garantiza el middleware de organización y dónde puede fallar el aislamiento entre tenants.

**Fecha:** abril 2026.

---

## Arquitectura resumida

| Pieza | Ubicación | Rol |
|--------|-----------|-----|
| Cliente Prisma | `backend/src/core/db/prisma.ts` | Instancia singleton; `log: ["error"]`. |
| Middleware de org | `backend/src/core/db/prismaOrganizationMiddleware.ts` | Inyecta `organizationId` en **algunas** consultas de **algunos** modelos. |
| Contexto ALS | `backend/src/core/db/organizationContext.ts` | `organizationId` por petición (`continueWithOrganizationContextForRequest`) o bypass (`runWithBypassOrganizationScope`). |
| Guard SQL crudo | `backend/src/core/db/prismaRawQueryGuard.ts` + `rawSqlScope.ts` | Bloquea `$queryRaw` / `$executeRaw` salvo `runSystemRawQuery*` o `safeQueryRaw*`. |
| Supabase (runtime) | Variables `DATABASE_URL`, `DIRECT_URL`; Auth/JWT en código aparte | Prisma usa **Postgres** (pooler típico en `DATABASE_URL`). No hay “aislamiento mágico” RLS automático en estas rutas Prisma salvo lo que implemente la aplicación + middleware. |

---

## 1. ¿`organizationId` se inyecta en todas las queries?

**No.**

### Modelos cubiertos por el middleware

Solo estos nombres de modelo Prisma están en `ORGANIZATION_SCOPED_MODELS`:

`Attendance`, `Contract`, `ContractTemplateCustom`, `OrganizationUser`, `OrganizationInvitation`, `Project`, `FinancialMovement`, `Worker`, `Supplier`.

### Tablas con `organization_id` en schema pero **fuera** del middleware

Ejemplos en `schema.prisma`: **`AutomationEvent`**, **`TrialEmailLog`**, **`PayrollProcessingMetric`**, etc. Las queries sobre ellos **no** reciben inyección automática; el aislamiento depende del código manual.

### Modelos sin columna directa de org

Muchos datos son multi-tenant solo vía **`projectId`** u otras FK (`Estimation`, `Payroll`, `MaterialOrder`, `Subcontract`, …). El middleware **no** añade `organizationId` ahí; hay que garantizar que el `projectId` (u otra clave) pertenezca a la org activa.

---

## 2. Qué operaciones **no** reciben inyección automática de `organizationId`

Definición en código (`prismaOrganizationMiddleware.ts`):

### Acciones que **sí** entran al middleware (modelo en lista), pero **sin** merge de `where.organizationId`

Si falta contexto de org (salvo bypass), para estas acciones **sí** se exige ALS **antes** de llegar a la consulta; pero el middleware **no modifica** el `where` — pasan tal cual:

| Acción | Comportamiento |
|--------|----------------|
| **`findUnique`** | Requiere contexto de org (si no bypass); **no** inyecta `organizationId`. |
| **`update`** | Igual. |
| **`delete`** | Igual. |
| **`upsert`** | Igual. |

**Riesgo:** Si el código usa solo `where: { id }` y el id pertenece a **otro** tenant, Prisma puede leer/actualizar/borrar esa fila. La documentación en código indica que el aislamiento debe validarse en controladores/servicios.

### Acciones que **sí** reciben inyección (`AND` + `organizationId`)

`findMany`, `findFirst`, `count`, `aggregate`, `groupBy`, `updateMany`, `deleteMany`.

### Acciones que **no** pasan por la lógica de contexto ni inyección

Para modelos **en** `ORGANIZATION_SCOPED_MODELS`, cualquier acción **no** listada en `ENFORCED_ACTIONS` sale del middleware **antes** de comprobar `getOrganizationScope()` — entre ellas típicamente:

| Acción | Efecto |
|--------|--------|
| **`create`** | **No** exige ALS de organización en el middleware y **no** inyecta `organizationId`. La aplicación debe enviar `organizationId` correcto en `data`. |
| **`createMany`** | Análogo (no está en `ENFORCED_ACTIONS`). |

**Implicación:** Un `create` mal parametrizado (p. ej. `organizationId` de otro tenant tomado de entrada sin validar) **no** es corregido por este middleware.

---

## 3. Transacciones (`$transaction`)

Las operaciones dentro de `prisma.$transaction(async (tx) => { ... })` siguen pasando por los mismos middlewares registrados en el cliente Prisma (el cliente transaccional está extendido de forma equivalente en el runtime habitual).

Las mismas reglas de §2 aplican a cada llamada `tx.*`: no hay un modo transaccional que active inyección extra por sí solo.

---

## 4. SQL crudo (`$queryRaw`, `$executeRaw`)

### Guard global

- Por defecto las raw queries **fallan** con `RawSqlExecutionBlockedError`.
- Solo se permiten dentro de:
  - **`runSystemRawQuery` / `runSystemRawQueryAsync`** — alcance `"system"` (metadatos, healthchecks, DDL controlado, consultas admin globales).
  - **`safeQueryRaw` / `safeQueryRawAsync`** — alcance `"tenant"` con `organizationId` en ALS de raw SQL; **el SQL sigue siendo responsabilidad del autor** (debe incluir filtros explícitos).

### ¿Hay queries raw sin filtro?

En el repositorio auditado, **`safeQueryRaw` / `safeQueryRawAsync` no tienen usos** fuera de su definición: no hay patrón estándar de raw SQL multi-tenant con filtro forzado por helper.

Las raw que sí existen van en **`runSystemRawQuery*`**, p. ej.:

- `app.ts`: `SELECT 1` (conectividad).
- `bootstrapSystem.ts`, `checkSchema.ts`: metadatos/schema.
- `admin.controller.ts` (`getAdminUsageRisk`): agregados sobre **`organizations`** sin restricción de tenant — coherente con **endpoint de administrador de plataforma**, no con usuario de una sola org.

**Riesgo:** cualquier nueva raw en alcance `system` que lea tablas de negocio sin revisión puede ser **cross-tenant por diseño**.

### Nota de implementación

`prismaRawQueryGuard.ts` registra `RAW SQL SCOPE:` en consola en cada raw permitida — útil en desarrollo; en producción puede añadir ruido a logs.

---

## 5. Riesgo de fuga entre tenants

| Origen | Descripción | Nivel típico |
|--------|-------------|----------------|
| **`findUnique` / `update` / `delete` / `upsert` por id** | Sin comprobar que la entidad pertenezca a `req.organizationId` (o equivalente). | **Alto** |
| **`create` / `createMany`** en modelos con middleware listado | Middleware **no** fuerza org en `data`; input manipulado o bug puede escribir en otro tenant si el código no valida. | **Alto** |
| **Modelos con `organization_id` fuera de la lista del middleware** | `findMany` / etc. sin `where` manual por org. | **Alto** si expuesto a usuarios finales |
| **Datos colgados de `projectId`** | IDs de proyecto de otro tenant en rutas sin validación previa. | **Alto** |
| **`runWithBypassOrganizationScope`** | Bypass intencional; cualquier consulta sin filtro manual es cross-tenant. | **Alto** si se usa mal en rutas HTTP estándar |
| **`findMany` con inyección** | Con ALS activo y modelo listado, reduce riesgo de olvidar filtro en reads masivos. | **Bajo** respecto a omisión de `organizationId` |
| **Endpoints solo para platform admin** | Lecturas globales esperadas; no son “fuga” si el control de acceso HTTP es correcto. | Contextual |

La membresía usuario–organización (`assertOrganizationAccess`, `attachOrganizationId`) es la base de **quién** puede actuar como qué org; el middleware Prisma **no sustituye** la validación “esta fila pertenece a esa org” para operaciones por id único ni para creates.

---

## 6. Lista de patrones “inseguros” (checklist para revisión)

1. **`findUnique` / `update` / `delete` / `upsert`** solo con `id` en modelos tenant-scoped del middleware **sin** comprobar org después de cargar o antes de mutar.
2. **`create`** de `Project`, `Worker`, etc. usando `organizationId` desde el body o parámetro sin igualarlo a la org de la sesión.
3. **Cualquier acceso** a `AutomationEvent`, `PayrollProcessingMetric`, `TrialEmailLog` (y similares) **sin** `where.organizationId` en rutas multi-tenant.
4. **Actualización por id** de `Payroll`, `Estimation`, `MaterialOrder`, etc. sin verificar que el proyecto pertenezca a la org activa.
5. **Raw SQL** nueva sin revisión de filtros de tenant si algún día se usa `safeQueryRaw` con SQL incompleto.
6. **Jobs/colas** que llamen a Prisma **fuera** del ALS de petición — sin `runWithOrganizationContext`, las operaciones que requieren scope pueden fallar o, si usan bypass, ser demasiado permisivas según el código.

---

## 7. Relación con Supabase

- Prisma se conecta al **mismo Postgres** que usa Supabase como motor.
- **Row Level Security (RLS)** en Supabase no aparece como capa obligatoria en el flujo Prisma descrito; el aislamiento depende de **aplicación + middleware parcial**.
- Auth JWT / `SUPABASE_SERVICE_ROLE_KEY` son ortogonales a esta lista: validan identidad y llamadas a APIs Supabase; **no** sustituyen los filtros Prisma anteriores.

---

## Referencias de código

- `backend/src/core/db/prisma.ts`
- `backend/src/core/db/prismaOrganizationMiddleware.ts`
- `backend/src/core/db/organizationContext.ts`
- `backend/src/core/db/rawSqlScope.ts`
- `backend/src/core/db/prismaRawQueryGuard.ts`
- `backend/src/core/organizations/organization.middleware.ts` (`attachOrganizationId`)
- `backend/src/core/organizations/organizationAccess.ts` (`assertOrganizationAccess`)
