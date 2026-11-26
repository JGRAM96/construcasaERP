# Alcance de organización en Prisma (middleware)

## Comportamiento

- Tras `attachOrganizationId`, el middleware Express envuelve `next()` con `runWithOrganizationContext(organizationId, …)`.
- El middleware de Prisma (`registerOrganizationScopeMiddleware`) intercepta operaciones de lectura/escritura en modelos con `organizationId` **obligatorio** e inyecta `where: { organizationId }` (combinado con `AND` al filtro existente).
- Sin contexto de organización y sin **bypass**, las consultas a esos modelos lanzan `OrganizationContextRequiredError`.

## Modelos incluidos

`ContractTemplateCustom`, `OrganizationUser`, `OrganizationInvitation`, `Project`, `FinancialMovement`, `Worker`, `Supplier`.

**Excluido:** `Contract` (`organizationId` opcional / legado).

## Acciones

Incluye: `findMany`, `findFirst`, `findUnique`, `count`, `aggregate`, `groupBy`, `update`, `updateMany`, `delete`, `deleteMany`, `upsert`.

## Consultas SQL raw (`$queryRaw` / `$executeRaw`)

Por defecto **bloqueadas** salvo que se ejecuten dentro de:

- **`runSystemRawQuery` / `runSystemRawQueryAsync`** — metadatos (`information_schema`, `pg_catalog`), `SELECT 1`, DDL de bootstrap (`ALTER TABLE …`).
- **`safeQueryRaw` / `safeQueryRawAsync(organizationId, fn)`** — el SQL debe filtrar por tenant explícitamente; el helper solo exige `organizationId` en contexto (no parsea el SQL).

Implementación: `rawSqlScope.ts` + `prismaRawQueryGuard.ts` (middleware Prisma).

## Bypass (casos sin header de org)

Usar `runWithBypassOrganizationScope(async () => { … })` para:

- Resolución de membresía en `attachOrganizationId`
- `POST /organizations`, `GET /organizations/me`
- Aceptar / rechazar / listar invitaciones por correo (`/organization/invitations/*` sin org)
- Cualquier script o job que deba ver varias organizaciones

## Export / borrado de organización

Tras validar permisos con `assertMember` / `assertOrgAdmin` (en bypass), el trabajo masivo usa `runWithOrganizationContext(organizationId, …)` para alinear el filtro automático con la org objetivo.

## Añadir nuevas rutas

Si una ruta usa `prisma` con modelos de la lista **sin** pasar por `attachOrganizationId`, debe usar bypass o envolver con `runWithOrganizationContext` el `organizationId` correcto.
