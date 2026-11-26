# 12 — Sistema de permisos

**Última revisión contra código:** abril 2026 (`backend/src/core/middleware/requirePermission.ts`, rutas en `backend/src/modules/**`)

## Registro de discrepancias (auditoría)

| Qué decía la versión anterior | Qué hace el código | Riesgo |
|------------------------------|-------------------|--------|
| Tabla API “homogénea” | Muchas rutas **no** montan `requirePermission` (p. ej. **GET** listado/detalle de proyectos sin permiso de recurso `projects`; **asistencia** completa sin `requirePermission`). Proveedores: parte del CRUD sin permiso en router. | Alto |
| “403 si RBAC activo” como regla simple | Además de `RBAC_ENFORCE=true`, existe **`RBAC_LOG_ONLY`**: en algunos casos registra y **no** bloquea — ver implementación. | Medio |

---

## Roles (datos)

- **`OrganizationUser.role`** como string (`owner`, `admin`, `residente`, `compras`, `member`, …).
- Normalización en middleware RBAC: roles de cuenta admin (`owner`/`admin`) suelen mapearse a `admin` para consultas en `RolePermission` (`normalizeRole` + `isAccountAdminRole`).

## Backend: `RolePermission`

- Tabla `role_permissions`: columnas Prisma `canView`, `canCreate`, `canEdit`, `canDelete`, `canApprove` → BD `can_view`, …
- **`@@unique([role, resource])`**.

### Middleware `requirePermission(resource, action)`

- Consulta `RolePermission` para `(normalizedRole, resource)` y comprueba el flag de acción.
- **`RBAC_ENFORCE`:** si **no** es `'true'`, y **no** está en modo log-only de forma que aún ejecute comprobaciones, el middleware **permite el paso sin consultar la tabla** (`next()` inmediato).
- **`RBAC_LOG_ONLY`:** según flags, puede registrar denegaciones sin bloquear.

**Consecuencia:** En despliegues sin `RBAC_ENFORCE=true`, la seguridad de autorización fina depende de **membresía de organización**, **planes**, **suscripción**, **planGuard** en rutas que lo usan, y validaciones en servicios — **no** de `RolePermission`.

## Frontend

- Hooks (`useUserRole`, `usePermissions`) consumen APIs de organizaciones y `/permissions/me`.
- La UI oculta acciones según flags; **no** sustituye controles del servidor.

## Cobertura real del backend (orientativa)

**Ejemplos donde sí aparece `requirePermission`** (lista no exhaustiva):  
workers (muchas rutas), payroll (rutas bajo `payroll.routes`), material orders, contracts, subcontracts, estimaciones, reports (parcial), permissions, organization users, suppliers (parcial), supplier-payments (parcial), materials.

**Ejemplos donde no aparece en el router revisado:**  
- **`projectAttendanceRouter`** — asistencia GET/PUT sin RBAC de recurso `attendance`.  
- **Proyectos:** varios **GET** sin `requirePermission` (listado, detalle, costos… — revisar `projects.routes.ts`).  
- **Proveedores:** list/create/patch/delete sin middleware de permiso en `suppliers.routes.ts` (sí en overview).

Para el estado exacto por endpoint, la fuente de verdad son los archivos `*.routes.ts`.

## Multi-tenant

- `organizationId` en middleware Prisma **no** cubre `findUnique` / `update` / `delete` / `upsert` por id solo en modelos scopeados — validación en servicios/controladores.
