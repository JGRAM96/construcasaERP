# Renderizado condicional en UI — permisos y roles

Este documento lista **dónde** la interfaz oculta o deshabilita acciones según `usePermissions`, `useUserRole`, o comprobaciones locales, y señala **posibles desajustes** (botones que “deberían” alinearse con backend/seed).

---

## Convenciones

- **`isAdmin`:** `role === "admin" || role === "owner"` (`usePermissions`).
- **`permissionsReady`:** evita flash de UI antes de conocer flags (subcontratos, proyecto).
- **Rol string en org object:** `config/page.tsx` usa `org.role` para exportar/eliminar empresa, independiente de `RolePermission`.

---

## Sidebar — `frontend/components/ui/Sidebar.tsx`

| Condición | Efecto |
|-----------|--------|
| `getDashboardHref(perms)` | Enlace “Dashboard” a `/dashboard`, `/dashboard/resident` o `/dashboard/compras` según payroll > attendance/workers > orders |
| `canViewProjects` | Muestra ítem “Obras” |
| `canManagePayroll` | Muestra “Nóminas” + subenlace “Nóminas generadas” |
| `canViewWorkers \|\| canManageWorkers` | Muestra “Personal” |
| `firstProjectId && canViewOrders` | Enlace “Pedidos” al primer proyecto |
| `firstProjectId && canManageAttendance` | Enlace “Asistencia” |
| `canViewOrders` | Ítem “Proveedores” |
| `showConfigSection = canViewProjects` | Bloque “Configuración” |
| `showConfigUsers = canEditOrganization` | Enlaces “Permisos” y “Usuarios” |
| `isAdmin` | Enlace “Plantillas” (`/config/contracts`) |
| Invitaciones | Visible si `showConfigSection` (no requiere `canEditOrganization`) |

**Observación:** “Invitaciones” aparece con solo `canViewProjects`, mientras que invitar usuarios vía API de org users requiere `organization.canEdit` en backend.

---

## Página listado obras — `projects/page.tsx`

| Condición | UI |
|-----------|-----|
| `canCreateProjects` | Botón/acción para crear obra |

---

## Detalle proyecto — `projects/[id]/page.tsx`

| Condición | UI |
|-----------|-----|
| `canEditProject = isAdmin \|\| role === "residente"` | Botón “Editar obra” |
| `canDeleteProjects` | Botón “Eliminar obra” |
| `isAdmin` | Botón “Registrar ingreso” (POST income) |
| `canViewFinancialDashboard` | Fetch y bloques que dependen de `summary` (costos, etc.) |
| `canViewEstimations` | Sección estimaciones + fetch GET estimations |
| `canMarkEstimationPaid` | Botón/modal marcar cobrada |
| `showSubcontractsSection` | Bloque subcontratos (incluye skeleton si !permissionsReady) |
| `canAccessSubcontractsUi` | Enlaces “Ver subcontratos” / “Nuevo subcontrato” |
| `canCreateSubcontracts` | Solo enlace “Nuevo subcontrato” |
| `navCards` | Oculta workers/attendance/subcontracts/payroll según flags; **pedidos sin filtro por permiso** |
| Enlace “Editar ubicación (clima)” | **Siempre** visible (segundo enlace a edit) — no gated por permiso |

**Posible inconsistencia:** “Registrar ingreso” solo `isAdmin`, pero API exige `financial.canApprove` (seed: solo admin tiene canApprove en financial — coherente para admin, pero no para un futuro rol delegado vía BD).

**Posible inconsistencia:** Edición de obra para **cualquier** `residente` sin comprobar `projects.canEdit` en UI (backend PATCH tampoco valida canEdit).

---

## Trabajadores — `workers/page.tsx`, `workers/new/page.tsx`, `projects/[id]/workers/page.tsx`, `workers/[id]/page.tsx`

| Condición | UI |
|-----------|-----|
| `!canViewWorkers && !canManageWorkers` | Bloqueo página listado (`workers/page`) |
| `canManageWorkers` | Alta, edición, acciones tabla, documentos |

---

## Asistencia — `projects/[id]/attendance/page.tsx`

| Condición | UI |
|-----------|-----|
| `!canManageAttendance` | Mensaje / bloqueo |

---

## Pedidos — `projects/[id]/orders/page.tsx`

| Condición | UI |
|-----------|-----|
| `canCreateOrders` | Botón “Nuevo pedido” y modal |
| `canApproveOrders` | Botones avanzar estado + edición compra en ciertos estados |
| *(ninguna)* | Botón “Eliminar” en fila (pendiente), botón “Ver” detalle — **sin `canViewOrders`** |
| `canApproveOrders` | En modal detalle: selector de estado con `disabled={!canApproveOrders}`; botón guardar cambio de estado solo si `canApproveOrders` |

**Riesgo:** Eliminar pedido en tabla **no** comprueba permisos (solo estado del pedido). Ver detalle sin `canViewOrders` en gate de página.

---

## Subcontratos — `projects/[id]/subcontracts/page.tsx`

| Condición | UI |
|-----------|-----|
| `!permissionsReady` | Loading |
| `!canViewSubcontracts` | Mensaje sin acceso |
| `canCreateSubcontracts` | Botón crear |
| `canApproveSubcontractPayments` | Acciones de pago / recibo |
| `canDeleteSubcontracts` | Eliminar subcontrato |

---

## Nómina — `payroll/page.tsx`, `payroll/history/page.tsx`, `payroll/[payrollId]/page.tsx`

| Condición | UI |
|-----------|-----|
| `!canManagePayroll` | Bloqueo páginas principal e historial |
| `canManageWorkers` | Upload en detalle nómina |

---

## Configuración — `config/page.tsx`, `config/users/page.tsx`, `config/permissions/page.tsx`, `config/contracts/page.tsx`

| Archivo | Condición | UI |
|---------|-----------|-----|
| `config/page.tsx` | `isAdmin` | Tarjetas enlace a permisos y plantillas |
| | `canEditOrganization` | Tarjeta usuarios |
| | `canDeleteOrganization(org)` (rol owner/admin en lista org) | Botón eliminar empresa |
| `config/users/page.tsx` | `!canEditOrganization` | Return acceso denegado |
| `config/permissions/page.tsx` | `!isAdmin` | Acceso denegado |
| `config/contracts/page.tsx` | `!canViewProjects` | Mensaje sin acceso |
| | `!isAdmin` | Mensaje solo administradores |

---

## Dashboards — `dashboard/page.tsx`, `dashboard/resident/page.tsx`, `dashboard/compras/page.tsx`, `dashboard/admin/page.tsx`

| Archivo | Comportamiento |
|---------|----------------|
| `dashboard/page.tsx` | `useUserRole` — redirección por `role` |
| `dashboard/resident/page.tsx` | Si `role` no es residente → replace `/dashboard`; **upload estimación y pedidos sin flags** |
| `dashboard/compras/page.tsx` | Solo `role` |
| `dashboard/admin/page.tsx` | Sin flags de permisos en grep |

---

## Layout — `app/(app)/layout.tsx`

- `usePermissions().loading` para posible gating global de layout (no oculta rutas enteras por archivo leído).

---

## Otros

- **`contracts/page.tsx`, `suppliers/page.tsx`:** solo `organizationId` — **sin** ocultar por `orders` o `contracts` permissions.
- **`projects/[id]/edit/page.tsx`:** solo `organizationId` — **sin** gate de edición por permiso en este archivo (la edición puede estar protegida solo por ruta/layout).

---

## Resumen: botones que podrían “deberían aparecer y no” (hipótesis de auditoría)

1. **Pedidos en tarjetas del proyecto:** visibles para todos los que ven la página; un rol solo lectura de proyecto podría ver el card “pedidos” sin tener `canViewOrders` en Sidebar (inconsistencia navegación vs detalle).

2. **Eliminar pedido:** visible para quien ve la lista; backend DELETE sin RBAC — más grave que un botón “faltante”.

3. **Dashboard resident:** flujo de estimación sin `canManageEstimations` / `canCreate` en UI; con `RBAC_ENFORCE=true` y sin permiso, el POST devuelve 403 y el usuario ve error al subir en lugar de botón oculto.

4. **Registrar ingreso:** oculto para no-admin aunque en BD se asigne `financial.canApprove` a otro rol en el futuro.

5. **Segundo enlace “Editar ubicación”** en detalle proyecto: no condicionado a `canEditProject` igual que el botón principal (mismo destino `/edit`).

---

*Fin UI_CONDITIONAL_RENDERING.md*
