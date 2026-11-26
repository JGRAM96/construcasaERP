# Arquitectura — Tuvia

Documento de referencia del estado **actual** del repositorio (backend + frontend). Rutas y nombres de archivos son los del código.

## Stack

| Capa | Tecnología |
|------|------------|
| Frontend | **Next.js** 15 (App Router), **React** 19, Tailwind |
| API | **Express** 4 (TypeScript), `ts-node` en dev / `dist` en prod |
| ORM / DB | **Prisma** 5 → **PostgreSQL** (típicamente **Supabase**; pooler + `DIRECT_DATABASE_URL` para migraciones) |
| Auth | **Supabase Auth** (JWT); backend valida con `@supabase/supabase-js` + **service role** |
| Pagos | **Stripe** (Checkout suscripción + webhooks) |
| PDF | Playwright / Puppeteer (según módulo) |

## Multi-tenant (`organizationId`)

- Cada recurso de negocio “de obra” cuelga de una **`Organization`** (UUID).
- El cliente envía **`X-Organization-Id`** (o `?organizationId=`) cuando opera en una org concreta.
- Si no hay header/query, el middleware **`attachOrganizationId`** resuelve la primera membresía del usuario o dispara auto-creación (ver `docs/AUTH_ORG_FLOW.md`).

### AsyncLocalStorage (ALS)

- **`backend/src/core/db/organizationContext.ts`**: `AsyncLocalStorage<OrganizationScopeStore>` con `{ organizationId, bypass }`.
- **`continueWithOrganizationContextForRequest(orgId, res, next)`**: envuelve el resto de la petición Express en `storage.run({ organizationId, bypass: false }, …)` para que los `await` en handlers **sigan** viendo el contexto (no basta con `run` + `next()` síncrono).
- **`runWithBypassOrganizationScope(fn)`**: `bypass: true` para consultas que cruzan tenants (p. ej. listar orgs del usuario, auto-create, seeds).
- **`runWithOrganizationContext(orgId, fn)`**: tareas puntuales con org fija.

### Middleware Prisma (inyección de `organizationId`)

- **`backend/src/core/db/prismaOrganizationMiddleware.ts`**: en modelos multi-tenant (`Project`, `Worker`, `OrganizationUser`, `Supplier`, `FinancialMovement`, `OrganizationInvitation`, `ContractTemplateCustom`), ciertas operaciones inyectan **`where.organizationId`** según el ALS.
- Sin ALS válido (sin bypass): operaciones afectadas lanzan **`OrganizationContextRequiredError`**.
- **`Contract`** no está en la lista de scoped (puede tener `organizationId` opcional / legado).

## Flujo de autenticación (Supabase → backend)

1. El frontend obtiene sesión Supabase y envía **`Authorization: Bearer <access_token>`**.
2. **`authenticateUser`** (`backend/src/core/auth/auth.middleware.ts`) llama `supabase.auth.getUser(token)` y asigna **`req.user`** (usuario Supabase).
3. Rutas que requieren tenant encadenan **`attachOrganizationId`** → **`ensureOrganizationPlan`** (alias `ensureUserPlan`) según necesidad → guards de plan.

No hay sincronización automática previa de Supabase → tabla **`User`** de Prisma en el middleware de auth; la creación de fila **`User`** ocurre en el flujo de org (middleware) o vía otros caminos de negocio.

## Flujo de request (frontend → API → Prisma → DB)

1. Next.js llama al API (origen permitido por CORS en `backend/src/app.ts`).
2. CORS → (opcional log de `Origin`) → **`POST /billing/webhook`** con body **raw** → **`express.json`** para el resto.
3. Router de Express monta prefijos (`/contracts`, `/projects`, `/organizations`, …).
4. Cadena típica: `authenticateUser` → `attachOrganizationId` → `ensureOrganizationPlan` → `planGuard*` → handler.
5. Handler usa **`prisma`**; las queries scoped reciben filtro de org vía ALS.

## Organización del backend (`backend/src/modules/`)

| Área | Contenido representativo |
|------|---------------------------|
| `construction/` | Proyectos, trabajadores, asistencia, nómina, pedidos materiales, estimaciones, residente, subcontratos, reportes |
| `contracts/`, `legal/`, `quick-contract/` | Motor de contratos, cláusulas, plantillas, contrato rápido |
| `organizations/`, `organization/` | CRUD org, usuarios de org, invitaciones |
| `billing/` | Checkout Stripe, webhook |
| `materials/`, `suppliers/` | Catálogo y proveedores |
| `permissions/` | RBAC por permisos |
| `user/` | Perfil / plan expuesto al cliente |
| `export/` | Exportaciones |
| `pdf/` | Generación PDF |

## Core compartido (`backend/src/core/`)

- `auth/`, `organizations/`, `plans/`, `db/` (prisma, ALS, middleware), `supabase/`, `weather/`, etc.
- `system/bootstrapSystem.ts`: arranque (p. ej. seeds / comprobaciones).

## Frontend (`frontend/`)

- App Router bajo `app/`; configuración mínima en `next.config.ts` (sin CSP definida en repo al momento de este documento).
- Variables públicas Stripe: `NEXT_PUBLIC_STRIPE_PRICE_PRO`, `NEXT_PUBLIC_STRIPE_PRICE_ENTERPRISE` (deben alinear con backend para webhooks).

## Referencias cruzadas

- Auth + org: `docs/AUTH_ORG_FLOW.md`
- Planes y límites: `docs/PLANS_AND_LIMITS.md`
- Stripe: `docs/STRIPE_INTEGRATION.md`
