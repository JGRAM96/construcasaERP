# 04 — Permisos y seguridad (CRÍTICO)

**Base:** `requirePermission.ts`, `organization.middleware.ts`, `prismaOrganizationMiddleware.ts`, `seedRolePermissions.ts`, rutas de `orders`, `payroll`, `contracts`, `storage`, y lectura parcial de servicios.

## RBAC: cómo funciona en código

- Middleware `requirePermission(resource, action)` lee `req.role` y consulta tabla **`RolePermission`**.
- **Condición gating:** si `RBAC_ENFORCE !== 'true'` **y** `RBAC_LOG_ONLY` no está activo, el middleware **hace `next()` sin comprobar nada** (`requirePermission.ts` líneas 93–96).  
  - **Severidad: CRÍTICA** — en despliegue sin `RBAC_ENFORCE=true`, las rutas que “parecen” protegidas por permisos **no lo están**.
- Con `RBAC_LOG_ONLY=true`, deniega en log pero **sigue permitiendo** la petición — solo para diagnóstico; riesgo si se deja en producción por error.

## Multi-tenant: `organizationId`

- **`attachOrganizationId`** resuelve org por header/query o membresía; inyecta `req.organizationId`.
- **Prisma middleware** inyecta `where.organizationId` solo para modelos en `ORGANIZATION_SCOPED_MODELS` (`prismaOrganizationMiddleware.ts`).  
  - **`MaterialOrder` no está en el Set** — el aislamiento depende de **joins/filtros en servicios** (`orders.service.ts` filtra vía `project: { organizationId }`). Correcto si no hay acceso directo por ID sin esas comprobaciones.
- **`findUnique` / `update` / `delete`:** el comentario en el middleware indica que **no** se inyecta org automáticamente — la validación debe estar en servicio; cualquier uso directo de Prisma con id de otra org sería **IDOR** si el servicio no filtra.

## Matriz por defecto: ¿qué puede hacer un “residente”?

Fuente: `backend/src/scripts/seedRolePermissions.ts` (`residente`):

| Recurso | canView | canCreate | canApprove | Comentario |
|---------|---------|-----------|------------|------------|
| payroll | **true** | false | false | Puede **ver** nómina (listados/detalles si RBAC activo) |
| contracts | **false** | false | false | API de contratos con `requirePermission` debería negar |
| financial | **false** | — | — | Endpoints `financial` requieren permiso explícito |
| orders | true | true | false | Ve y crea pedidos; **no** aprueba/compra/factura |

**Respuesta directa (con RBAC aplicado y datos seed):**

- **Facturas (pedidos / compras):** residente **no** tiene `orders.canApprove` — rutas `PATCH /orders/:id/status`, `POST /orders/:id/invoice` exigen `canApprove` en `orders.routes.ts`.
- **Totales de nómina:** con `payroll.canView: true`, **sí** está previsto que pueda **ver** datos de nómina a nivel API (no “cero exposición” por rol residente en el seed).
- **Datos financieros de contratos:** `contracts` en false — no debería pasar `requirePermission('contracts', …)`; si algún endpoint omite ese middleware, sería bug.

## Endpoints revisados (órdenes, nómina, recibos, contratos)

- **Órdenes** (`orders.routes.ts`): `canView` listado/detalle; `canCreate` alta; `canApprove` cambio estado y factura; `canDelete` borrado — alineado con seed.
- **Nómina** (`payroll.routes.ts`): múltiples `requirePermission('payroll', …)` — si RBAC desactivado, todo abierto a usuario autenticado con org.
- **Contratos** (`contract.routes.ts`): `requirePermission('contracts', …)` en listado/descarga/generación según ruta.
- **Recibos de nómina:** rutas en `payroll.routes.ts` / handlers en `payroll.controller.ts` con permisos `payroll` — revisar cada handler para `canView` vs `canCreate` (no sustituye revisión de payloads).

## Exposición y riesgos concretos

### 1) Firma de URLs de storage (`POST /storage/signed-url`)

- **Código:** `storage.routes.ts` — solo `authenticateUser`; **no** `attachOrganizationId` ni `requirePermission`.
- **Servicio:** `createSignedUrlForPublicStorageUrl` valida host Supabase, bucket permitido y path parseado — **no** comprueba que el objeto pertenezca a la organización del usuario.
- **Severidad: ALTA** — cualquier usuario autenticado que conozca o adivine una URL pública de storage en bucket permitido puede obtener URL firmada. La confidencialidad depende de **secreto de path** (p. ej. UUID en ruta), no de autorización de negocio.

### 2) RBAC desactivado por defecto

- **Severidad: CRÍTICA** si en producción `RBAC_ENFORCE` no está a `true`.

### 3) IDOR en recursos con `findUnique`

- Depende de que **cada** servicio filtre por org/proyecto. Patrón correcto en `orders.service.ts` (`getOrderById` con `project: { organizationId }`).  
- **Severidad: MEDIA** — riesgo residual en endpoints nuevos mal copiados.

### 4) Overexposure de campos JSON

- Contratos y formularios con `Json` en `Contract.formData` — si un endpoint lista contratos para un rol con `canView`, la API puede devolver **todo** el JSON; revisar serializers por rol si hay PII.

## Lista breve (severidad)

| Hallazgo | Severidad |
|----------|-----------|
| `RBAC_ENFORCE` no true → permisos no aplicados | **Crítica** |
| `POST /storage/signed-url` sin vínculo org/objeto | **Alta** |
| Middleware Prisma no cubre todos los modelos tenant | **Media** (mitigado si servicios bien escritos) |
| Validación de permisos duplicada (payroll vs contracts) | **Media** (consistencia / bugs) |
| `RBAC_LOG_ONLY` en prod | **Alta** (bypass efectivo) |
