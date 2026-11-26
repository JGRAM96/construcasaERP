# 02 — Arquitectura backend

**Raíz:** `backend/src/`  
**Última revisión contra código:** abril 2026

## Registro de discrepancias (auditoría)

| Qué decía la versión anterior | Qué hace el código | Riesgo |
|------------------------------|-------------------|--------|
| Árbol con carpeta `bootstrap/` | Bootstrap principal: `system/bootstrapSystem.ts` (import desde `app.ts`). | Bajo |
| Flujo 402 “según rol admin en escrituras” | `ensureActiveSubscription` (versión actual) **no** filtra por rol para devolver 402 en POST/PATCH/PUT/DELETE sin suscripción; ver `06-billing-system.md` actualizado. | Medio |
| Lista cerrada de prefijos | Además existen `/admin` (platform admin), `/feedback`, `/demo-request`, cron internos `POST /internal/cron/trial-emails` y `POST /internal/cron/usage-risk`. | Bajo |

---

## Punto de entrada

- **`app.ts`:** `dotenv`, `createApp()`, `bootstrapSystem()`, escucha en `PORT` (default `10000`).
- **`createApp.ts`:** instancia Express, CORS, webhook Stripe **antes** de `express.json`, routers, `apiErrorHandler`.

## Estructura de carpetas (resumen)

```
src/
  app.ts                 # listen + bootstrap
  createApp.ts           # Express app, montaje de routers
  system/                # bootstrapSystem, seeds
  core/
    auth/                # authenticateUser
    admin/               # requirePlatformAdmin
    db/                  # prisma, organizationContext, prismaOrganizationMiddleware, rawSqlScope
    http/                # cors, errorMiddleware, apiError
    jobs/                # InMemoryJobQueue (payroll PDF background)
    logging/
    middleware/          # requirePermission (RBAC)
    organizations/       # organization.middleware, organizationAccess, accountRole
    plans/                 # ensureOrganizationPlan, ensureActiveSubscription, planGuard, plan.service
    supabase/
  modules/
    billing/             # Stripe, webhook, billing routes
    contracts/
    construction/        # projects, workers, attendance, payroll (attendancePayrollSync), reports, resident, subcontracts, estimations
    demoRequest/
    export/
    feedback/
    internal/cron/       # trial emails, usage risk
    legal/
    materials/
    organization/        # users, invitations bajo /organization
    organizations/       # organizations.routes, organizationById
    pdf/                   # pdf.service, pdfPlaywright, pdfBrowser
    payroll/               # payrollReceipt.service (recibos PDF, cola + Map jobs async)
    permissions/
    quick-contract/
    storage/
    suppliers/
    user/
    admin/
  services/              # contracts (template engine, validator), ai.service, export
  types/express.d.ts     # req.user, req.organizationId, req.organizationPlanContext, req.role
```

## Módulos principales (rutas montadas en `createApp.ts`)

| Prefijo | Módulo |
|---------|--------|
| `/contracts` | Contratos, plantillas, preview, bulk, variables |
| `/legal` | Opciones y variables de cláusulas (cadena con auth + org + plan + suscripción según ruta) |
| `/quick-contract` | Contrato rápido |
| `/user` | Usuario / plan |
| `/projects` | Estimaciones, resident, CRUD proyectos, workers, orders, **attendance**, payroll, subcontratos por proyecto |
| `/subcontracts` | Subcontratos globales |
| `/workers` | Trabajadores |
| `/orders` | Pedidos materiales |
| `/payroll` | Nómina global (lista, detalle, recibos, async jobs) |
| `/reports` | Reportes |
| `/organizations` | Org (me, crear, export con suscripción, etc.) |
| `/organization` | Invitaciones, usuarios org, rutas por id |
| `/materials` | Materiales |
| `/permissions` | Permisos RolePermission |
| `/suppliers`, `/supplier-payments` | Proveedores y pagos |
| `/storage` | Firmas / uploads |
| `/export` | Exportaciones |
| `/billing` | Checkout, portal, confirm-session (sin webhook aquí) |
| `/feedback` | POST feedback autenticado |
| `/demo-request` | Público, leads |
| `/admin` | Admin de plataforma (`authenticateUser` + `requirePlatformAdmin`) |

**Webhook Stripe:** `POST /billing/webhook` — registrado **antes** de `express.json`, body raw JSON.

**Cron internos:** `POST /internal/cron/trial-emails`, `POST /internal/cron/usage-risk` (según despliegue/proxy).

## Flujo de una request (Express)

1. CORS + `express.json` (límite 10mb) + `urlencoded`.
2. Router por prefijo; cada ruta define su cadena.
3. Patrones frecuentes:
   - `authenticateUser` → JWT Supabase, `req.user`.
   - `attachOrganizationId` → `req.organizationId`, `req.role`; ALS para middleware Prisma en modelo tenant.
   - `ensureOrganizationPlan` → `req.organizationPlanContext`.
   - `ensureActiveSubscription` → si no hay acceso de suscripción/trial: **escrituras** → 402 (salvo allowlist mínima y rutas bajo `/billing/`); **GET/HEAD** → en general permitidos salvo rutas de “alto valor” listadas en el middleware (export, download PDF, signed-url, etc.).
   - `requirePermission(resource, action)` → **solo efectivo** si `RBAC_ENFORCE=true` (o modo log según env); si no, `next()` sin consultar `RolePermission`.
4. `apiErrorHandler` al final.

## Middlewares clave

| Middleware | Archivo | Función |
|------------|---------|---------|
| Auth | `core/auth/auth.middleware.ts` | `Authorization: Bearer <supabase_jwt>` |
| Organización | `core/organizations/organization.middleware.ts` | Header `X-Organization-Id` o query `organizationId`; si varias membresías sin header → 400 `ORG_HEADER_REQUIRED`; si ninguna membresía → crea org BASIC (primer acceso) |
| Plan | `core/plans/ensureUserPlan.ts` (`ensureOrganizationPlan`) | Carga `organizationPlanContext` |
| Suscripción | `core/plans/ensureActiveSubscription.ts` | Gate 402 / lectura condicional (ver código para lista exacta de GET bloqueados) |
| RBAC | `core/middleware/requirePermission.ts` | Tabla `RolePermission`; depende de env |
| Plan guard | `core/plans/planGuard.ts` | Capacidad obras/trabajadores, contratos, etc. |

## Servicios internos / patrones

- **Multi-tenant:** middleware Prisma inyecta `organizationId` en `findMany`/`findFirst`/etc. para modelos listados en `prismaOrganizationMiddleware.ts`. **`findUnique` / `update` / `delete` / `upsert` no reciben inyección automática** — el aislamiento debe validarse en servicios.
- **Capas:** `routes` → `controller` → `service` + Prisma.
- **PDF:** Playwright (`pdfPlaywright.service.ts`), navegador singleton `pdfBrowser.ts`, concurrencia `PDF_MAX_CONCURRENCY` (`p-limit`).
- **Jobs:** `InMemoryJobQueue` + estado en memoria para PDF combinado de nómina (ver `07-payroll-system.md`, `13-job-queue.md`).
- **Asistencia → nómina (borrador):** `attendancePayrollSync.service.ts` invocado desde `saveAttendance` (`attendance.service.ts`).
