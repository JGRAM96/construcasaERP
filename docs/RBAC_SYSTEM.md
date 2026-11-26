# RBAC System — Estado Actual

Documentación técnica basada en el análisis del código actual del proyecto.

---

## 1. Roles

### Lista completa de roles existentes

| Rol | Ubicación | Origen |
|-----|-----------|--------|
| `owner` | DB: `OrganizationUser.role` | Asignado al crear organización |
| `admin` | Normalizado desde `owner` | Código: `requirePermission.ts`, `useUserRole.ts` |
| `residente` | DB: `OrganizationUser.role` | Invitación / seed |
| `compras` | DB: `OrganizationUser.role` | Invitación / seed |
| `member` | DB: `OrganizationUser.role` | Valor por defecto en schema |

### Dónde están definidos

**Base de datos (Prisma):**
```prisma
// backend/prisma/schema.prisma
model OrganizationUser {
  role String @default("member")
  // ...
}
```

No hay enum de roles en Prisma. El campo `role` es `String` libre.

**Backend (constantes):**
```typescript
// backend/src/modules/permissions/permissions.service.ts
const ROLES = ['admin', 'residente', 'compras'] as const;
```

**Frontend:**
```typescript
// frontend/hooks/useUserRole.ts
export type Role = "admin" | "residente" | "compras" | null;
```

**Normalización owner → admin:**
- `requirePermission.ts`: `if (r === 'owner') return 'admin';`
- `useUserRole.ts`: `if (r === "owner" || r === "admin") return "admin";`
- `permissions.service.ts`: `if (r === 'owner') return 'admin';`

### Dinámicos vs hardcodeados

- **Roles en DB:** Dinámicos (string libre en `OrganizationUser.role`).
- **Roles en permisos:** Hardcodeados en `RolePermission` (seed migration) y en `permissions.service.ts` (`ROLES`).
- **Frontend:** Hardcodeados en tipo `Role` y en `getNavItems()` del Sidebar.

---

## 2. Permisos

### Lista de permisos existentes

**Recursos (resources):**
```typescript
// backend/src/modules/permissions/permissions.service.ts
const RESOURCES = ['workers', 'payroll', 'attendance', 'orders', 'projects', 'reports', 'contracts'] as const;
```

**Acciones (flags por recurso):**
- `canView`
- `canCreate`
- `canEdit`
- `canDelete`
- `canApprove`

### Estructura

**Tabla `role_permissions` (Prisma):**
```prisma
model RolePermission {
  id        String  @id @default(uuid())
  role      String
  resource  String
  canView   Boolean @default(false)
  canCreate Boolean @default(false)
  canEdit   Boolean @default(false)
  canDelete Boolean @default(false)
  canApprove Boolean @default(false)
  @@unique([role, resource])
}
```

### Relación con roles

Cada combinación `(role, resource)` tiene 5 flags booleanos. Los permisos se obtienen consultando esta tabla.

**Nota:** El recurso `organization` se usa en `requirePermission('organization', 'canEdit')` para la ruta de usuarios de organización, pero **no está en `RESOURCES`** del permissions.service. Existe en la lógica de rutas pero puede no estar seedeado.

### Dónde viven

- **DB:** Tabla `role_permissions`, seedeada en migration `20260313150000_add_role_permissions`.
- **Código:** `permissions.service.ts` (listar, obtener por rol, actualizar).

---

## 3. Lógica de autorización (Backend)

### Middlewares

1. **authenticateUser** (`auth.middleware.ts`)
   - Valida `Authorization: Bearer <token>` con Supabase.
   - Asigna `req.user` (objeto usuario de Supabase).

2. **attachOrganizationId** (`organization.middleware.ts`)
   - Lee `X-Organization-Id` o usa la primera organización del usuario.
   - Verifica membresía en `OrganizationUser`.
   - Asigna `req.organizationId` y `req.role`.

3. **requirePermission(resource, action)** (`requirePermission.ts`)
   - Debe ejecutarse **después** de `attachOrganizationId`.
   - Consulta `RolePermission` por `(role, resource)`.
   - Admin bypass: si `role === 'admin'`, siempre permite.
   - Variables de entorno:
     - `RBAC_ENFORCE=true`: activa la validación.
     - `RBAC_LOG_ONLY=true`: registra denegaciones pero permite la petición.

### Rutas que usan requirePermission

| Ruta | Recurso | Acción |
|------|---------|--------|
| POST /projects | projects | canCreate |
| DELETE /projects/:id | projects | canDelete |
| POST /projects/:projectId/orders | orders | canCreate |
| PATCH /orders/:id/status | orders | canApprove |
| /organization/* (users, invite, etc.) | organization | canEdit |

**Rutas sin requirePermission:** La mayoría (workers, payroll, attendance, reports, etc.) solo usan `authenticateUser` + `attachOrganizationId`. El control de acceso se hace por `organizationId` (scope), no por permisos RBAC.

---

## 4. Frontend

### useUserRole

**Ubicación:** `frontend/hooks/useUserRole.ts`

**Fuente de datos:** API `GET /organizations/me`

**Código real:**
```typescript
const data = await apiClient.get<{ organizations: Array<{ id: string; name: string; role: string }> }>("/organizations/me");
```

**Backend:** `organizations.routes.ts` → `getMyOrganizations` → `getOrganizationsForUser(userId)`. Devuelve `{ organizations: [{ id, name, ownerId, owner, planType, role, createdAt }] }`. El frontend usa `id`, `name`, `role`.

**Retorno:**
- `role`: "admin" | "residente" | "compras" | null
- `organizationId`: id de la org actual (primera o la indicada)
- `organizations`, `loading`, `error`, `refetch`

**Cache/estado:** Estado local con `useState`. No hay Context ni cache global. Cada componente que usa el hook hace su propia petición.

### usePermissions

**Ubicación:** `frontend/hooks/useUserRole.ts` (mismo archivo)

**Fuente de datos:**
1. `useUserRole()` para obtener `role`
2. API `GET /permissions/me` cuando `role` está disponible

**Código real:**
```typescript
apiClient.get<{ permissions: PermissionRecord[] }>("/permissions/me")
```

**Problema:** El endpoint `/permissions/me` devuelve `{ permissions: [...] }`. El controller `getMyPermissionsHandler` llama a `getPermissionsForRole(role ?? '')` y devuelve `res.json({ permissions })` — correcto.

**Mapeo a flags legacy:**
`permissionsToFlags()` convierte los registros de la API en flags como:
- `canCreateProjects`, `canDeleteProjects`, `canEditOrganization`
- `canManageWorkers`, `canManagePayroll`, `canManageAttendance`
- `canViewProjects`, `canCreateOrders`, `canViewOrders`, `canApproveOrders`, `canUploadInvoices`
- `canViewFinancialDashboard`

**Fallback:** Si `perms.length === 0`, usa un objeto `fallback` hardcodeado por rol.

**Cache:** Ninguno. Cada mount del hook hace petición a `/permissions/me`.

---

## 5. Flujo completo

```
1. Usuario hace login (Supabase Auth)
   → JWT en sesión

2. Frontend: useUserRole()
   → GET /organizations/me (con Bearer token)
   → Backend: authenticateUser → (no attachOrganizationId en esta ruta)
   → getMyOrganizations(userId) → OrganizationUser con role
   → Respuesta: { organizations: [{ id, name, role, ... }] }

3. Frontend: usePermissions() (si usa permisos)
   → useUserRole() para role
   → GET /permissions/me (con Bearer + X-Organization-Id si hay)
   → Backend: authenticateUser → attachOrganizationId → listPermissionsHandler
   → getPermissionsForRole(role) → RolePermission
   → Respuesta: { permissions: [...] }

4. Validación en backend (cada request protegido):
   → authenticateUser: valida JWT, req.user
   → attachOrganizationId: req.organizationId, req.role
   → requirePermission (si aplica): consulta RolePermission, compara action

5. Render UI:
   → Sidebar: getNavItems(role, firstProjectId) — solo por role, no por permisos
   → Páginas: canManageWorkers, canManagePayroll, etc. para mostrar/ocultar acciones
```

---

## 6. Problemas detectados

### Inconsistencias

1. **organization no está en RESOURCES:** Se usa `requirePermission('organization', 'canEdit')` pero `organization` no está en el array `RESOURCES` de permissions.service. Puede no estar seedeado en `role_permissions`.

2. **Rutas sin requirePermission:** Workers, payroll, attendance, reports no usan RBAC. El acceso se controla solo por `organizationId`. Un residente podría acceder a endpoints de payroll si el backend no valida permisos adicionales.

3. **RBAC_ENFORCE:** Por defecto no está en `true`. Si no se configura, `requirePermission` no hace nada (next() siempre).

### Hardcoding

1. **Sidebar:** La navegación se basa en `role` con `if (role === "admin")` etc. No usa los permisos de la API.
2. **Fallback en usePermissions:** Si la API falla o devuelve vacío, se usa lógica hardcodeada por rol.
3. **ROLES y RESOURCES:** Arrays fijos en permissions.service.

### Falta de escalabilidad

1. **Nuevos recursos:** Agregar un recurso (ej. `suppliers`) requiere: migration/seed en `role_permissions`, actualizar `RESOURCES`, actualizar `permissionsToFlags`, actualizar rutas con `requirePermission`.
2. **Sin ABAC:** No hay permisos a nivel de recurso (ej. "solo sus proyectos").
3. **Sin cache en frontend:** Cada componente que usa usePermissions hace una petición a `/permissions/me`.
