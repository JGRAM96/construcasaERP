# Uso de permisos en frontend — `useUserRole` y `usePermissions`

## Archivo fuente: `frontend/hooks/useUserRole.ts`

### `useUserRole(organizationId?: string | null)`

**Responsabilidad:** Obtener el rol del usuario en la organización (o la primera org) mediante `GET /organizations/me`.

**Estado devuelto:**
| Campo | Tipo | Descripción |
|-------|------|-------------|
| `role` | `"admin" \| "owner" \| "residente" \| "compras" \| null` | Normalizado desde API; `owner` y `admin` se distinguen. |
| `organizationId` | `string \| null` | Id de la org activa inferida. |
| `organizations` | `Array<{ id, name, role }>` | Lista de membresías. |
| `loading` | `boolean` | Carga inicial. |
| `error` | `string \| null` | Mensaje si falla la petición. |
| `refetch` | `() => Promise<void>` | Recarga rol/org. |

**Notas:**
- Si `GET /organizations/me` falla, `role` queda `null` y `error` se setea.
- `normalizeRole`: `owner` → `"owner"`; `admin` → `"admin"`; otros roles conocidos; resto → `null`.

---

### `usePermissions(organizationId?: string | null)`

**Flujo:**
1. Usa `useUserRole(organizationId)`.
2. Cuando `loading` es false y `role` existe, llama `GET /permissions/me` con `organizationId` en opciones si aplica.
3. Mapea el array `permissions` con `permissionsToFlags(apiPerms)`.

**Estado devuelto (además de flags):**
| Campo | Descripción |
|-------|-------------|
| `role` | Igual que `useUserRole`. |
| `loading` | Carga del rol (no incluye explícitamente la espera de `/permissions/me` en el mismo flag — la petición de permisos se dispara después). |
| `organizationId` | Id de org. |
| `permissionsReady` | `true` tras intentar cargar permisos (éxito o fallo: en catch se vacía array y se marca ready). |
| `isAdmin` | `role === "admin" \|\| role === "owner"` |

---

## Función `permissionsToFlags` — listado exhaustivo de flags

Cada flag es **derivado solo de `GET /permissions/me`**, sin fallback a true por defecto salvo `def(v) => v ?? false`.

| Flag | Fórmula (recurso API) |
|------|------------------------|
| `canCreateProjects` | `projects.canCreate` |
| `canDeleteProjects` | `projects.canDelete` |
| `canEditOrganization` | `organization.canEdit` |
| `canViewFinancialDashboard` | **`reports.canView`** *(no `financial.canView`)* |
| `canViewWorkers` | `workers.canView` |
| `canManageWorkers` | `workers.canCreate \|\| canEdit \|\| canDelete` |
| `canManagePayroll` | `payroll.canCreate \|\| canEdit \|\| canDelete` |
| `canViewProjects` | `projects.canView` |
| `canCreateOrders` | `orders.canCreate` |
| `canManageAttendance` | `attendance.canCreate \|\| canEdit` |
| `canViewOrders` | `orders.canView` |
| `canApproveOrders` | `orders.canApprove` |
| `canUploadInvoices` | `orders.canApprove` *(alias; mismo valor que aprobar)* |
| `canViewSubcontracts` | `subcontracts.canView` |
| `canCreateSubcontracts` | `subcontracts.canCreate` |
| `canApproveSubcontractPayments` | `subcontracts.canApprove` |
| `canDeleteSubcontracts` | `subcontracts.canDelete` |
| `canViewEstimations` | `estimations.canView` |
| `canManageEstimations` | `estimations.canCreate \|\| canEdit \|\| canDelete` |
| `canMarkEstimationPaid` | `estimations.canApprove` |

**Recursos en BD que no generan flag dedicado en el hook:**  
`contracts` (completo), `financial` (completo — el dashboard financiero usa `reports`).

---

## Uso por pantalla / componente

### `frontend/app/(app)/layout.tsx`
- `usePermissions()` → solo `loading` renombrado a `permissionsLoading` (efecto de layout global).

### `frontend/components/ui/Sidebar.tsx`
- `isAdmin`, `canManagePayroll`, `canViewWorkers`, `canManageWorkers`, `canViewOrders`, `canViewProjects`, `canManageAttendance`, `canEditOrganization`, `organizationId`
- Lógica `getDashboardHref`: prioridad payroll → resident (asistencia/trabajadores) → compras (pedidos) → default `/dashboard`
- `getNavItems`: muestra Obras, Nóminas, Personal, Pedidos (primer proyecto), Asistencia, Proveedores según permisos
- Submenú “Nóminas generadas” si `canManagePayroll`
- Sección configuración si `canViewProjects`; enlaces Permisos/Usuarios si `canEditOrganization`; Plantillas si `isAdmin`; Invitaciones siempre dentro de config si `showConfigSection`

### `frontend/app/(app)/projects/page.tsx`
- `canCreateProjects` → botón crear obra

### `frontend/app/(app)/projects/[id]/page.tsx`
- `permissionsReady`, `isAdmin`, `canViewFinancialDashboard`, `canManageWorkers`, `canManageAttendance`, `canManagePayroll`, `canViewSubcontracts`, `canCreateSubcontracts`, `canDeleteProjects`, `canViewEstimations`, `canMarkEstimationPaid`
- Tarjetas navegación: workers/attendance/subcontracts/payroll filtradas por flags; **pedidos: comentario en código “visible to all”** (sin flag `canViewOrders`)
- Editar obra: `canEditProject = isAdmin || role === "residente"`
- Eliminar: `canDeleteProjects`
- Registrar ingreso: **`isAdmin`**
- Resumen financiero fetch: `canViewFinancialDashboard`
- Estimaciones: fetch lista si `canViewEstimations`; botón marcar cobrada si `canMarkEstimationPaid`
- Subcontratos: sección según `showSubcontractsSection` / `canAccessSubcontractsUi`

### `frontend/app/(app)/projects/[id]/workers/page.tsx`
- `canManageWorkers` → acceso página, tabla acciones, modal alta

### `frontend/app/(app)/projects/[id]/attendance/page.tsx`
- `canManageAttendance`

### `frontend/app/(app)/projects/[id]/orders/page.tsx`
- `canCreateOrders`, `canApproveOrders`
- Eliminar pedido: **sin** chequeo de permiso (solo estado del pedido)

### `frontend/app/(app)/projects/[id]/subcontracts/page.tsx`
- `permissionsReady`, `canViewSubcontracts`, `canCreateSubcontracts`, `canApproveSubcontractPayments`, `canDeleteSubcontracts`

### `frontend/app/(app)/workers/page.tsx`
- `canViewWorkers`, `canManageWorkers`

### `frontend/app/(app)/workers/new/page.tsx`
- `canManageWorkers`

### `frontend/app/(app)/workers/[id]/page.tsx`
- `canManageWorkers`

### `frontend/app/(app)/payroll/page.tsx`
- `canManagePayroll`, `canManageWorkers`

### `frontend/app/(app)/payroll/history/page.tsx`
- `canManagePayroll`

### `frontend/app/(app)/payroll/[payrollId]/page.tsx`
- `canManageWorkers` (upload)

### `frontend/app/(app)/config/page.tsx`
- `isAdmin`, `canEditOrganization`
- Enlaces permisos/plantillas para `isAdmin`; usuarios para `canEditOrganization`
- Eliminar/exportar empresa: `canDeleteOrganization(org)` por rol string en objeto org (**no** usa flags API)

### `frontend/app/(app)/config/permissions/page.tsx`
- `isAdmin`, `organizationId`, `roleLoading` — edición matriz solo admin

### `frontend/app/(app)/config/users/page.tsx`
- `canEditOrganization` — bloqueo de página si false

### `frontend/app/(app)/config/contracts/page.tsx`
- `organizationId`, `canViewProjects`, `isAdmin`, `roleLoading` — contenido admin y gate `canViewProjects`

### `frontend/app/(app)/dashboard/page.tsx`
- Solo `useUserRole` (redirecciones por rol)

### `frontend/app/(app)/dashboard/resident/page.tsx`
- `usePermissions` → solo `role` para forzar residente; **no** usa flags para estimaciones/pedidos

### `frontend/app/(app)/dashboard/compras/page.tsx`
- `usePermissions` → solo `role`

### `frontend/app/(app)/dashboard/admin/page.tsx`
- Solo `useUserRole` → `organizationId`

### `frontend/app/(app)/contracts/page.tsx`
- Solo `useUserRole` → `organizationId`

### `frontend/app/(app)/suppliers/page.tsx`
- Solo `useUserRole` → `organizationId`

### `frontend/components/ContractGenerationModal.tsx`, `PdfPreviewModal.tsx`
- Solo `organizationId` desde `useUserRole`

---

## Flags **no** referenciados en ningún `.tsx` (búsqueda en `frontend/`)

- `canManageEstimations`
- `canUploadInvoices` (duplicado semántico de `canApproveOrders` para facturas; sin uso explícito bajo ese nombre)

*Nota:* `canViewWorkers` se usa en `workers/page.tsx` y Sidebar; `canViewProjects` en contracts y Sidebar.

---

*Fin FRONTEND_PERMISSION_USAGE.md*
