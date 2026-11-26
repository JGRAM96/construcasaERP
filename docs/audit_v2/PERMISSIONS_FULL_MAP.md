# Mapa completo de permisos por recurso (auditoría v2)

Documento generado a partir del código en `backend/src/scripts/seedRolePermissions.ts`, `backend/src/modules/permissions/permissions.service.ts`, `frontend/hooks/useUserRole.ts`, rutas Express y pantallas Next.js.

**Acciones estándar en `RolePermission`:** `canView`, `canCreate`, `canEdit`, `canDelete`, `canApprove`.

**Roles en seed y UI de configuración:** `admin`, `residente`, `compras`.  
En frontend, `owner` se trata como `isAdmin` para UI; en `requirePermission` el rol `owner` se normaliza a `admin` y hace bypass.

**Recursos en API/Prisma (`permissions.service` RESOURCES):**  
`workers`, `payroll`, `attendance`, `orders`, `projects`, `subcontracts`, `estimations`, `reports`, `contracts`, `organization`, `financial`.

---

## 1. `workers`

### Permisos disponibles
| Acción | Uso típico |
|--------|------------|
| canView | Ver listados y detalle |
| canCreate | Alta de trabajadores |
| canEdit | Edición / asignación |
| canDelete | Baja |
| canApprove | *(seed: siempre false para los tres roles)* |

### Roles — valores del seed (`seedRolePermissions.ts`)
| Rol | canView | canCreate | canEdit | canDelete | canApprove |
|-----|---------|-----------|---------|-----------|------------|
| admin | ✓ | ✓ | ✓ | ✓ | ✗ |
| residente | ✓ | ✓ | ✓ | ✗ | ✗ |
| compras | ✓ | ✗ | ✗ | ✗ | ✗ |

### Frontend — flags derivados (`permissionsToFlags`)
- `canViewWorkers` ← `workers.canView`
- `canManageWorkers` ← `workers.canCreate || canEdit || canDelete`

**Archivos / pantallas:**  
`frontend/app/(app)/workers/page.tsx`, `workers/new/page.tsx`, `workers/[id]/page.tsx`, `projects/[id]/workers/page.tsx`, `payroll/page.tsx`, `payroll/[payrollId]/page.tsx` (upload PDF según `canManageWorkers`), `Sidebar.tsx` (navegación).

### Backend — rutas
**Sin `requirePermission`** (solo `authenticateUser` + `attachOrganizationId` donde aplica):

- `GET /projects/:projectId/workers` — listar en obra  
- `GET /projects/:projectId/workers/available`  
- `POST /projects/:projectId/workers` — crear en obra  
- `POST /projects/:projectId/workers/:workerId` — asignar  
- `DELETE /projects/:projectId/workers/:workerId` — desasignar  
- `GET /workers` — listado global  
- `GET /workers/:id`  
- `PATCH /workers/:id`  
- `DELETE /workers/:id`  
- `GET /workers/:id/contracts`  
- `POST /workers/:id/documents`  

**Conclusión backend:** el recurso `workers` está **modelado en BD y expuesto en `/permissions/me`**, pero **no hay middleware RBAC** en las rutas de trabajadores.

---

## 2. `payroll`

### Permisos disponibles
| Acción | Uso típico |
|--------|------------|
| canView | Ver nóminas |
| canCreate | Generar nómina |
| canEdit | Ajustar ítems / reemplazar |
| canDelete | *(seed admin: false)* |
| canApprove | *(seed: false)* |

### Roles — seed
| Rol | canView | canCreate | canEdit | canDelete | canApprove |
|-----|---------|-----------|---------|-----------|------------|
| admin | ✓ | ✓ | ✓ | ✗ | ✗ |
| residente | ✓ | ✗ | ✗ | ✗ | ✗ |
| compras | ✗ | ✗ | ✗ | ✗ | ✗ |

### Frontend — flags
- `canManagePayroll` ← `payroll.canCreate || canEdit || canDelete`

**Pantallas:** `payroll/page.tsx`, `payroll/history/page.tsx`, `payroll/[payrollId]/page.tsx` (solo `canManageWorkers` para upload), `projects/[id]/page.tsx` (sección nómina), `Sidebar.tsx`.

### Backend — rutas (montaje `/projects` y `/payroll`)
**Sin `requirePermission`:**  
`POST /projects/:projectId/payroll/generate`, `POST .../replace`, `GET .../payroll`,  
`GET /payroll`, `POST /payroll/generate/force`, `POST /payroll/:id/receipts/bulk`, `GET /payroll/:id/receipts/history`, `GET /payroll/:id/receipts`, `GET /payroll/:id/receipt/:workerId`, `GET /payroll/:id`, `PATCH /payroll/:id/items`, `POST /payroll/:id/close`.

**Conclusión backend:** **ninguna** ruta de nómina usa `requirePermission('payroll', ...)`.

---

## 3. `projects`

### Permisos disponibles
Todas las acciones estándar; en seed `canApprove` es false para todos.

### Roles — seed
| Rol | canView | canCreate | canEdit | canDelete | canApprove |
|-----|---------|-----------|---------|-----------|------------|
| admin | ✓ | ✓ | ✓ | ✓ | ✗ |
| residente | ✓ | ✗ | ✗ | ✗ | ✗ |
| compras | ✓ | ✗ | ✗ | ✗ | ✗ |

### Frontend — flags
- `canViewProjects` ← `projects.canView`
- `canCreateProjects` ← `projects.canCreate`
- `canDeleteProjects` ← `projects.canDelete`  
- **No hay flag explícito `canEditProjects`**; la UI usa `canEditProject = isAdmin || role === "residente"` en `projects/[id]/page.tsx` y enlace de edición **sin** comprobar `projects.canEdit`.

**Pantallas:** `projects/page.tsx`, `projects/[id]/page.tsx`, `projects/[id]/edit/page.tsx`, `config/contracts/page.tsx` (usa `canViewProjects` + `isAdmin`), `Sidebar.tsx`.

### Backend — rutas (`/projects`)
| Método | Ruta | RBAC |
|--------|------|------|
| GET | `/` | No |
| POST | `/` | `requirePermission('projects','canCreate')` |
| GET | `/:projectId/costs` | No |
| GET | `/:projectId/financial-movements` | No |
| POST | `/:projectId/income` | `requirePermission('financial','canApprove')` *(ver sección financial)* |
| GET | `/:id` | No |
| PATCH | `/:id` | No |
| DELETE | `/:id` | `requirePermission('projects','canDelete')` |

**Inconsistencia:** `PATCH /projects/:id` no valida `projects.canEdit` ni otro permiso RBAC.

---

## 4. `contracts`

### Permisos disponibles
Acciones estándar; seed usa `canEdit`/`canDelete`/`canApprove` en false para la mayoría.

### Roles — seed
| Rol | canView | canCreate | canEdit | canDelete | canApprove |
|-----|---------|-----------|---------|-----------|------------|
| admin | ✓ | ✓ | ✗ | ✗ | ✗ |
| residente | ✗ | ✗ | ✗ | ✗ | ✗ |
| compras | ✗ | ✗ | ✗ | ✗ | ✗ |

### Frontend — flags
**`permissionsToFlags` no mapea el recurso `contracts`.**  
La UI de contratos y plantillas usa **`useUserRole`** para `organizationId` y **`isAdmin` / `canViewProjects`** (`config/contracts/page.tsx`, `contracts/page.tsx`), no flags `contracts.*`.

### Backend — rutas (`/contracts`, `/legal`, `/quick-contract`)
- Contratos: `authenticateUser`, `attachOrganizationId` (donde aplica), `ensureUserPlan`, `planGuardContracts` — **sin `requirePermission('contracts', ...)`**.
- Plantillas: `POST/GET/PATCH /contracts/templates/...` — auth + org, **sin RBAC por recurso contracts**.

**Conclusión:** permiso `contracts` existe en BD/seed/API pero **no se aplica en middleware** de rutas de contratos.

---

## 5. `subcontracts`

### Permisos disponibles
Acciones estándar; `canApprove` usado para pagos y recibos.

### Roles — seed
| Rol | canView | canCreate | canEdit | canDelete | canApprove |
|-----|---------|-----------|---------|-----------|------------|
| admin | ✓ | ✓ | ✓ | ✓ | ✓ |
| residente | ✓ | ✓ | ✗ | ✗ | ✗ |
| compras | ✓ | ✗ | ✗ | ✗ | ✗ |

### Frontend — flags
- `canViewSubcontracts`, `canCreateSubcontracts`, `canApproveSubcontractPayments`, `canDeleteSubcontracts`

**Pantallas:** `projects/[id]/page.tsx`, `projects/[id]/subcontracts/page.tsx`, `Sidebar` (indirecto vía proyecto).

### Backend — rutas
**Con `requirePermission`:**  
`GET /projects/:projectId/subcontracts` → `subcontracts` canView  
`POST /projects/:projectId/subcontracts` → canCreate  
`GET /subcontracts/:id` → canView  
`PATCH /subcontracts/:id` → canEdit  
`DELETE /subcontracts/:id` → canDelete  
`POST /subcontracts/:id/payments`, `DELETE .../payments/:paymentId`, `POST .../receipt` → canApprove  

**Subcontratos es el módulo con cobertura RBAC más completa en backend** (junto estimaciones y parte de pedidos/proyectos).

---

## 6. `estimations`

### Permisos disponibles
Acciones estándar; `canApprove` para “marcar cobrada”.

### Roles — seed
| Rol | canView | canCreate | canEdit | canDelete | canApprove |
|-----|---------|-----------|---------|-----------|------------|
| admin | ✓ | ✓ | ✓ | ✓ | ✓ |
| residente | ✓ | ✓ | ✗ | ✗ | ✗ |
| compras | ✗ | ✗ | ✗ | ✗ | ✗ |

### Frontend — flags
- `canViewEstimations` ← `estimations.canView`
- `canManageEstimations` ← create|edit|delete *(definido en hook; **no** referenciado en `.tsx` del repo auditado)*
- `canMarkEstimationPaid` ← `estimations.canApprove`

**Pantallas:** `projects/[id]/page.tsx` (lista, modal cobrada), `dashboard/resident/page.tsx` (sube estimación **sin** comprobar `canCreate`/`canManageEstimations` — solo redirección si `role !== "residente"`).

### Backend — rutas
| Ruta | RBAC |
|------|------|
| GET `/projects/:projectId/estimations` | `requirePermission('estimations','canView')` |
| POST `/projects/:projectId/estimations` | `requirePermission('estimations','canCreate')` |
| POST `.../estimations/:estimationId/mark-paid` | `requirePermission('estimations','canApprove')` |

**Resident-summary** (`GET /projects/:projectId/resident-summary`) **sin** requirePermission.

---

## 7. `financial`

### Permisos disponibles
En seed se usa sobre todo `canView` y `canApprove` (ingresos).

### Roles — seed
| Rol | canView | canCreate | canEdit | canDelete | canApprove |
|-----|---------|-----------|---------|-----------|------------|
| admin | ✓ | ✗ | ✗ | ✗ | ✓ |
| residente | ✓ | ✗ | ✗ | ✗ | ✗ |
| compras | ✓ | ✗ | ✗ | ✗ | ✗ |

### Frontend — flags
**No hay `canViewFinancial` desde `financial`.**  
`canViewFinancialDashboard` se calcula desde **`reports.canView`** (`rep?.canView`), no desde `financial.*`.

**Botón “Registrar ingreso”** en `projects/[id]/page.tsx`: **`isAdmin` únicamente** (no comprueba `financial.canApprove`).

### Backend
- `POST /projects/:projectId/income` → `requirePermission('financial','canApprove')`

**Conclusión:** el seed da `financial.canApprove` solo a admin; el UI de ingreso usa `isAdmin`, no el flag de `financial`. Otros endpoints “financieros” (movimientos, costos) **no** tienen `requirePermission('financial', ...)`.

---

## 8. `orders` (pedidos de material)

### Permisos disponibles
Acciones estándar; en seed `canEdit` es false para todos.

### Roles — seed
| Rol | canView | canCreate | canEdit | canDelete | canApprove |
|-----|---------|-----------|---------|-----------|------------|
| admin | ✓ | ✓ | ✗ | ✗ | ✓ |
| residente | ✓ | ✓ | ✗ | ✗ | ✗ |
| compras | ✓ | ✗ | ✗ | ✗ | ✓ |

### Frontend — flags
- `canCreateOrders`, `canViewOrders`, `canApproveOrders`, `canUploadInvoices` (= `orders.canApprove`)

**Uso real en TSX:** `canCreateOrders`, `canApproveOrders` en `projects/[id]/orders/page.tsx`; `canViewOrders` en `Sidebar.tsx`.  
**`canUploadInvoices`:** definido en el hook, **sin usos** en componentes auditados.

**Pantallas:** `projects/[id]/orders/page.tsx`, `dashboard/resident/page.tsx` (carga pedidos sin flags), `Sidebar.tsx`.

### Backend — rutas
| Ruta | RBAC |
|------|------|
| GET `/projects/:projectId/orders` | **No** |
| POST `/projects/:projectId/orders` | `requirePermission('orders','canCreate')` |
| GET `/orders/:id` | **No** |
| DELETE `/orders/:id` | **No** |
| PATCH `/orders/:id/status` | `requirePermission('orders','canApprove')` |
| POST `/orders/:id/invoice` | **No** |

---

## Recursos relacionados (no pedidos explícitamente pero críticos para auditoría)

### `attendance`
- Seed: admin/residente con view/create/edit; compras sin acceso.
- Hook: `canManageAttendance` ← attendance create|edit.
- Rutas `GET/PUT /projects/:projectId/attendance`: **sin** `requirePermission`.

### `reports`
- Seed: solo admin con `canView` true; residente/compras false.
- Hook: `canViewFinancialDashboard` ← **solo** `reports.canView`.
- Ruta `GET /reports/projects/:id/financial-summary`: **sin** `requirePermission('reports', ...)`.

### `organization`
- Seed: solo admin `canEdit` true.
- Hook: `canEditOrganization` ← `organization.canEdit`.
- Rutas `/organization/.../users`, invite, etc.: **`requirePermission('organization','canEdit')`** en el router de usuarios.
- Export/delete org: **sin** requirePermission (solo `authenticateUser`).

---

## Variable de entorno `RBAC_ENFORCE`

En `requirePermission.ts`, si **`RBAC_ENFORCE` no es exactamente `'true'`** y **`RBAC_LOG_ONLY`** no es true, el middleware **no comprueba permisos** y deja pasar la petición. Documentar en despliegue: sin `RBAC_ENFORCE=true`, las rutas listadas con `requirePermission` **no bloquean** en runtime.

---

*Fin PERMISSIONS_FULL_MAP.md*
