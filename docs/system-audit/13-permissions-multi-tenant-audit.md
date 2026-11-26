# Auditoría profunda — sistema de permisos multi-tenant

Documento generado a partir del análisis técnico del repositorio (`RolePermission`, middleware RBAC, módulo permissions, hooks frontend, seed).

---

## 1. Naturaleza de `RolePermission`: global (aplicación)

**Conclusión:** la tabla es **una sola matriz para todo el sistema**, no por tenant.

**Evidencia en schema** (`backend/prisma/schema.prisma`):

- Campos: `id`, `role`, `resource`, flags `canView` … `canApprove`.
- **`@@unique([role, resource])`** — la unicidad es solo por **nombre de rol + recurso**, sin `organizationId`.

**`RolePermission` no está** en `ORGANIZATION_SCOPED_MODELS` de `prismaOrganizationMiddleware.ts`; no existe aislamiento por org vía middleware Prisma para este modelo.

Por tanto **no es híbrido**: no hay dimensión organización en datos ni en las consultas revisadas.

---

## 2. Comprobaciones

| Pregunta | Respuesta |
|----------|-----------|
| ¿Existe `organizationId` en `RolePermission`? | **No.** |
| ¿Se filtra por `organizationId` en queries? | **No.** Todas las consultas usan solo `role` y/o `resource` y/o `id`. |
| ¿`findUnique` sin scope? | **`requirePermission`** usa **`findFirst({ where: { role, resource } })`**. **`updatePermission`** usa **`update({ where: { id } })`** — el `id` identifica una **fila global**. El seed usa **`upsert`** por clave compuesta `(role, resource)` — también global. |
| ¿Frontend cachea permisos sin org? | **`AppAuthProvider`** mantiene un solo `organizationId` y **`apiPerms`**. **`GET /permissions/me`** usa **`apiClient`** con **`X-Organization-Id`** cuando se pasa `organizationId`. La matriz efectiva depende del **rol** que el backend resuelve para esa petición; al ser datos globales por rol, **dos orgs con el mismo nombre de rol comparten flags**. El estado en React no es un mapa persistente por org en IndexedDB en el flujo revisado. |

---

## 3. Escenario: usuario en dos organizaciones — cambia permisos en una

**Backend**

1. `attachOrganizationId` fija `req.role` según membresía en la org del header (`OrganizationUser`).
2. Un administrador en la org **A** llama **`PATCH /permissions/:id`** y actualiza la fila correspondiente (p. ej. par `residente` + `payroll`).
3. Esa fila es **única en toda la BD** para ese par `(role, resource)`.
4. En la org **B**, usuarios con el mismo **nombre de rol** usan **la misma fila** en `requirePermission` y en **`GET /permissions/me`**.

**Efecto:** el cambio **afecta a la otra organización** — por diseño de datos global, no solo por caché de cliente.

**Frontend**

- Tras **`GET /organizations/me`**, **`useAppAuthData`** usa **`const target = orgs[0]`** para `organizationId` y `role` (`frontend/hooks/useUserRole.ts`).
- **`getOrganizationsForUser`** no define **`orderBy`** explícito; el orden de `orgs[]` depende del motor/orden implícito.
- Si la UI selecciona otra org pero el provider no sincroniza `organizationId`, **`X-Organization-Id`** en **`/permissions/me`** puede no coincidir con la org mostrada — existe **`warnOrgMismatch`** en desarrollo cuando `usePermissions(organizationId)` no coincide con la org del contexto.

---

## 4. Causa raíz del comportamiento “permisos compartidos entre organizaciones”

**Datos**

1. **`RolePermission` no tiene clave ni columna de tenant** — políticas **globales** por `(role, resource)` en toda la aplicación.

**Código**

2. **`requirePermission`**, **`getPermissionsForRole`**, **`listAllPermissions`** y **`updatePermission`** **no usan `organizationId`** — solo `role` / `resource` / `id`.
3. **`PATCH /permissions/:id`** actualiza por **`id`** de fila global; los logs pueden incluir `req.organizationId` como metadato **sin** delimitar filas por org.

**En una línea:** el sistema implementa **RBAC por nombre de rol a nivel instancia**, no RBAC por organización.

---

## 5. Riesgos

| Riesgo | Descripción |
|--------|-------------|
| Escalación de privilegios (config) | Quien pueda editar permisos (`organization.canEdit` + RBAC si aplica) **modifica reglas que aplican a todos los tenants** para ese `role`/`resource`. |
| Política compartida entre tenants | No es fuga de datos de obra/trabajadores vía `RolePermission`, pero sí **compartición de definición** de qué puede hacer cada rol nominal (`residente`, `compras`, etc.). |
| Inconsistencia front/contexto | Org activa = **`orgs[0]`** puede no ser la org seleccionada en UI; sumado a matriz global por rol, refuerza errores de interpretación. |

---

## 6. Diagrama de flujo (RBAC en petición)

```mermaid
flowchart TD
  A[Cliente HTTP + JWT] --> B[authenticateUser]
  B --> C[attachOrganizationId]
  C --> D["req.organizationId, req.role desde OrganizationUser de esta org"]
  D --> E[Otros middlewares plan / suscripción]
  E --> F{RBAC_ENFORCE true o LOG_ONLY?}
  F -->|No| G[next sin leer RolePermission]
  F -->|Sí| H["prisma.rolePermission.findFirst where role + resource"]
  H --> I{flags permiten acción?}
  I -->|Sí| J[next]
  I -->|No| K[403]

  subgraph datos["Tabla role_permissions"]
    H -.->|"sin organizationId"| datos
  end
```

---

## 7. Queries / mutaciones sobre `RolePermission` (superficie en repo)

| Ubicación | Operación | Alcance |
|-----------|-----------|---------|
| `core/middleware/requirePermission.ts` | `findFirst` | `{ role, resource }` — global |
| `modules/permissions/permissions.service.ts` — `listAllPermissions` | `findMany` | Sin filtro tenant |
| `permissions.service.ts` — `getPermissionsForRole` | `findMany` | `{ role }` — global |
| `permissions.service.ts` — `updatePermission` | `update` | `{ id }` — fila global |
| `modules/construction/payroll/payroll.controller.ts` — `memberCanCreateContracts` | `findFirst` | `{ role, resource: 'contracts' }` — global |
| `scripts/seedRolePermissions.ts` | `findFirst` / `upsert` | `{ role, resource }` — global |

---

## Archivos clave citados

- `backend/prisma/schema.prisma` — modelo `RolePermission`
- `backend/src/modules/permissions/*` — servicio y controlador
- `backend/src/core/middleware/requirePermission.ts`
- `backend/src/scripts/seedRolePermissions.ts`
- `frontend/hooks/useUserRole.ts` — `AppAuthProvider`, `usePermissions`, `orgs[0]`
- `frontend/lib/apiClient.ts` — header `X-Organization-Id`

---

*Este documento es diagnóstico; no incluye propuestas de solución.*
