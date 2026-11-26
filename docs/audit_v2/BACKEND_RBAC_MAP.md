# Mapa RBAC backend — `requirePermission`, rutas protegidas y huecos

## Comportamiento del middleware

**Archivo:** `backend/src/core/middleware/requirePermission.ts`

- Acciones: `canView` | `canCreate` | `canEdit` | `canDelete` | `canApprove`
- Normalización de rol: `owner` → `admin` para la consulta a `RolePermission` y para **bypass**: si `normalizedRole === 'admin'`, permite todo sin leer BD.
- **`RBAC_ENFORCE`:** debe ser exactamente `'true'` para aplicar denegación. Si es false y **`RBAC_LOG_ONLY`** no es true → **`next()` sin comprobar permisos**.
- **`RBAC_LOG_ONLY`:** si true, registra ALLOW/DENIED pero **sigue** con `next()` incluso en denegación.

**Orden típico:** `authenticateUser` → `attachOrganizationId` (pone `req.role`, `req.organizationId`) → `requirePermission(...)`.

---

## Listado exhaustivo de `requirePermission(resource, action)` en código fuente

| # | Archivo | Resource | Action | Notas |
|---|---------|----------|--------|------|
| 1 | `construction/projects/projects.routes.ts` | `projects` | `canCreate` | POST `/` |
| 2 | mismo | `financial` | `canApprove` | POST `/:projectId/income` |
| 3 | mismo | `projects` | `canDelete` | DELETE `/:id` |
| 4 | `construction/estimations/estimations.routes.ts` | `estimations` | `canView` | GET `/:projectId/estimations` |
| 5 | mismo | `estimations` | `canCreate` | POST `/:projectId/estimations` |
| 6 | mismo | `estimations` | `canApprove` | POST `.../mark-paid` |
| 7 | `construction/subcontracts/subcontracts.routes.ts` | `subcontracts` | `canView` | GET proyecto y GET `/:id` |
| 8 | mismo | `subcontracts` | `canCreate` | POST proyecto |
| 9 | mismo | `subcontracts` | `canEdit` | PATCH `/:id` |
| 10 | mismo | `subcontracts` | `canDelete` | DELETE `/:id` |
| 11–13 | mismo | `subcontracts` | `canApprove` | POST payments, DELETE payment, POST receipt |
| 14 | `construction/material-orders/orders.routes.ts` | `orders` | `canCreate` | POST `/:projectId/orders` |
| 15 | mismo | `orders` | `canApprove` | PATCH `/:id/status` |
| 16 | `organization/users/organization.users.routes.ts` | `organization` | `canEdit` | **Router.use** — todas las rutas bajo `/organization` de este router tras auth+org |

**Total instancias en rutas:** 16 líneas de invocación (algunas acciones repetidas en varios métodos).

---

## Rutas con protección RBAC (resumen por prefijo montado en `app.ts`)

### `/projects` (routers: estimations, resident, projects, workers, orders, attendance, payroll, subcontracts)

| Método | Path relativo | Protección |
|--------|---------------|------------|
| POST | `/` | `projects` canCreate |
| POST | `/:projectId/income` | `financial` canApprove |
| DELETE | `/:id` | `projects` canDelete |
| GET | `/:projectId/estimations` | `estimations` canView |
| POST | `/:projectId/estimations` | `estimations` canCreate |
| POST | `/:projectId/estimations/:estimationId/mark-paid` | `estimations` canApprove |
| GET | `/:projectId/subcontracts` | `subcontracts` canView |
| POST | `/:projectId/subcontracts` | `subcontracts` canCreate |
| POST | `/:projectId/orders` | `orders` canCreate |

### `/subcontracts`

| Método | Path | Protección |
|--------|------|------------|
| GET | `/:id` | `subcontracts` canView |
| PATCH | `/:id` | `subcontracts` canEdit |
| DELETE | `/:id` | `subcontracts` canDelete |
| POST | `/:id/payments` | `subcontracts` canApprove |
| DELETE | `/:id/payments/:paymentId` | `subcontracts` canApprove |
| POST | `/:id/payments/:paymentId/receipt` | `subcontracts` canApprove |

### `/orders`

| Método | Path | Protección |
|--------|------|------------|
| PATCH | `/:id/status` | `orders` canApprove |

### `/organization` (solo `organization.users` router — rutas relativas tras el prefijo)

**Todas** tras `requirePermission('organization','canEdit')`:
- GET `/users`
- PATCH `/users/:userId/role`
- DELETE `/users/:userId`
- POST `/invite`
- POST `/invitations/:id/resend`
- DELETE `/invitations/:id`

---

## Rutas **sin** `requirePermission` (autenticación u otros guards solamente)

Montajes principales desde `backend/src/app.ts`:

### `/contracts` + `templateUpload`
- GET `/`, POST `/preview`, POST `/generate`, POST `/bulk`, POST `/regenerate/:id`, GET `/:id/download`
- `/contracts/templates/*` (upload, CRUD plantillas)
- **Guards:** `authenticateUser`, `attachOrganizationId`, `ensureUserPlan`, `planGuardContracts` donde aplica — **sin RBAC por recurso**

### `/legal`
- GET `/options`: auth + plan
- GET `/variables`: **sin authenticateUser en archivo** (handler puede validar internamente — revisar controller)

### `/quick-contract`
- GET `/form` — sin auth en ruta
- POST `/preview`, `/generate` — auth + plan

### `/user`
- GET `/plan` — auth + plan

### `/projects` — rutas **no** listadas arriba
- GET `/` (listar proyectos), GET `/:id`, PATCH `/:id`, GET `/:projectId/costs`, GET `/:projectId/financial-movements`
- GET `/:projectId/resident-summary`
- Workers: todos los endpoints bajo `projectWorkersRouter` y `workersRouter`
- Attendance: GET/PUT `/:projectId/attendance`
- Payroll: todos los de `projectPayrollRouter` y `payrollRouter`
- Orders: GET `/:projectId/orders`; en router `/orders`: GET `/:id`, DELETE `/:id`, POST `/:id/invoice`

### `/reports`
- GET `/projects/:id/financial-summary` — auth + org **sin** `reports.canView`

### `/organizations`
- POST `/`, GET `/me`, GET `/:id/export`, DELETE `/:id` — **sin** requirePermission

### `/organization`
- Invitations: GET `/invitations/me`, POST accept/decline — sin RBAC middleware
- `organizationById`: GET `/:id/export`, DELETE `/:id` — sin RBAC

### `/materials`
- GET `/search` — **sin auth** en `materials.routes.ts`

### `/permissions`
- GET `/`, GET `/me`, PATCH `/:id` — control de admin en **controller** para list global y PATCH, no middleware por recurso

### `/suppliers`
- CRUD completo — auth + org, **sin** requirePermission

---

## Inconsistencias detectadas (backend)

1. **`RBAC_ENFORCE`:** Por defecto el middleware **no restringe** salvo variable explícita; auditoría de seguridad debe verificar entorno.

2. **`owner`:** En middleware se normaliza a `admin` y hace **bypass total** de comprobación de flags (igual que admin).

3. **Proyectos:** `PATCH /projects/:id` sin comprobar `projects.canEdit` (existe en BD/seed).

4. **Pedidos:** `GET` listado/detalle, `DELETE`, `POST /invoice` sin RBAC; solo create y patch status protegidos.

5. **Nómina, trabajadores, asistencia, reportes financieros:** sin `requirePermission` a pesar de recursos en `RolePermission`.

6. **Ingresos:** UI usa `isAdmin`; API usa `financial.canApprove` — alineación inconsistente (ver SYSTEM_INCONSISTENCIES).

7. **`/permissions/me`:** No usa middleware; cualquier miembro autenticado obtiene permisos de su rol (correcto). `GET /permissions/` devuelve todo si admin en controller.

8. **Legal GET `/variables`:** Posible endpoint sin cadena auth completa — revisar `legal.controller.ts` en endurecimiento.

---

*Fin BACKEND_RBAC_MAP.md*
