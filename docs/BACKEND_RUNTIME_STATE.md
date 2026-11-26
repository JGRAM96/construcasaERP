# Backend Runtime State

Documentación técnica basada en el análisis del código actual.

---

## 1. Estructura

### Arquitectura

Monolito modular con Express. Módulos por dominio, rutas montadas en `app.ts`.

### Módulos principales

| Módulo | Ruta base | Descripción |
|--------|-----------|-------------|
| contracts | /contracts | Contratos de obra |
| legal | /legal | Cláusulas, variables legales |
| quick-contract | /quick-contract | Contrato rápido (wizard) |
| user | /user | Usuario actual |
| projects | /projects | Proyectos, estimaciones, residente, workers, orders, attendance, payroll |
| workers | /workers | Workers (perfil, documentos, CRUD) |
| orders | /orders | Material orders (status, invoice) |
| payroll | /payroll | Nóminas |
| reports | /reports | Reportes financieros |
| organizations | /organizations | Crear org, listar mis orgs |
| organization | /organization | Invitaciones, usuarios org |
| materials | /materials | Búsqueda de materiales |
| permissions | /permissions | RBAC (listar, me, PATCH) |
| estimations | /projects | Estimaciones por proyecto |

---

## 2. Rutas (endpoints)

### Contracts
- `GET /contracts` — listar
- `POST /contracts/generate` — generar PDF
- `GET /contracts/:id` — detalle

### Legal
- `GET /legal/clauses` — cláusulas
- `GET /legal/variables` — variables

### Quick Contract
- `GET /quick-contract/form` — formulario
- `POST /quick-contract/generate` — generar

### User
- `GET /user` — usuario actual

### Projects
- `GET /projects` — listar (auth, org)
- `POST /projects` — crear (requirePermission projects canCreate)
- `GET /projects/:projectId/costs` — costos
- `GET /projects/:id` — detalle
- `PATCH /projects/:id` — actualizar
- `DELETE /projects/:id` — eliminar (requirePermission projects canDelete)

### Estimations (montado en /projects)
- `GET /projects/:projectId/estimations`
- `POST /projects/:projectId/estimations`

### Resident
- `GET /projects/resident/dashboard` — dashboard residente

### Workers (project-scoped)
- `GET /projects/:projectId/workers` — listar
- `GET /projects/:projectId/workers/available` — disponibles para asignar
- `POST /projects/:projectId/workers` — crear y asignar
- `POST /projects/:projectId/workers/:workerId` — asignar existente
- `DELETE /projects/:projectId/workers/:workerId` — desasignar

### Workers (global)
- `GET /workers/:id` — perfil
- `POST /workers/:id/documents` — upsert documento
- `PATCH /workers/:id` — actualizar
- `DELETE /workers/:id` — eliminar

### Orders (project-scoped)
- `GET /projects/:projectId/orders` — listar
- `POST /projects/:projectId/orders` — crear (requirePermission orders canCreate)

### Orders (global)
- `GET /orders/:id` — detalle
- `PATCH /orders/:id/status` — cambiar status (requirePermission orders canApprove)
- `POST /orders/:id/invoice` — agregar factura

### Payroll (project-scoped)
- `POST /projects/:projectId/payroll/generate` — generar
- `POST /projects/:projectId/payroll/replace` — reemplazar

### Payroll (global)
- `GET /payroll` — listar (org)
- `GET /payroll/:id` — detalle
- `PATCH /payroll/:id/items` — editar items
- `POST /payroll/:id/close` — cerrar
- `GET /payroll/:id/receipts` — PDF combinado (archiva un PDF por ítem en Storage)
- `GET /payroll/:id/receipts/history` — historial JSON de recibos guardados

### Attendance
- `GET /projects/:projectId/attendance` — por semana
- `PUT /projects/:projectId/attendance` — guardar

### Reports
- `GET /reports/financial` — reporte financiero

### Organizations
- `POST /organizations` — crear
- `GET /organizations/me` — mis organizaciones

### Organization (invitations + users)
- `GET /organization/users` — usuarios (requirePermission organization canEdit)
- `PATCH /organization/users/:userId/role` — cambiar rol
- `DELETE /organization/users/:userId` — eliminar
- `POST /organization/invite` — invitar
- `GET /organization/invitations` — listar invitaciones
- `POST /organization/invitations/:id/resend` — reenviar
- `DELETE /organization/invitations/:id` — eliminar

### Materials
- `GET /materials/search` — búsqueda

### Permissions
- `GET /permissions` — listar (admin: todos, otro: su rol)
- `GET /permissions/me` — mis permisos
- `PATCH /permissions/:id` — actualizar (solo admin)

---

## 3. Entidades clave

| Entidad | ¿Existe? | Ubicación |
|---------|----------|-----------|
| suppliers | **NO** | No hay modelo ni rutas. Frontend llama `GET /suppliers` pero el endpoint no existe. |
| permissions | **SÍ** | `RolePermission` en Prisma, módulo permissions |
| workers | **SÍ** | `Worker`, `WorkerProject`, `WorkerDocument` en Prisma, módulo workers |

---

## 4. Lógica de negocio

### Servicios principales

- `projects.service.ts` — CRUD proyectos, verificación org
- `workers.service.ts` — CRUD workers, asignación a proyectos, documentos
- `orders.service.ts` — CRUD pedidos, estados, factura
- `payroll.service.ts` — generar, listar, cerrar, reemplazar nóminas
- `attendance.service.ts` — get/save asistencia por semana
- `organizations.service.ts` — crear org, listar por usuario
- `permissions.service.ts` — listar/actualizar RolePermission

### Dependencias

- Payroll depende de Attendance (genera desde registros de asistencia)
- Payroll crea `FinancialMovement` al generar
- Workers se asignan a proyectos vía `WorkerProject`
- Orders pertenecen a proyectos; `MaterialPurchase` opcional por orden

---

## 5. Middlewares

| Middleware | Función |
|------------|---------|
| `authenticateUser` | Valida JWT Supabase, asigna `req.user` |
| `attachOrganizationId` | X-Organization-Id o primera org, asigna `req.organizationId`, `req.role` |
| `requirePermission(resource, action)` | Consulta RolePermission, deniega si no tiene permiso |

**Orden típico:** `authenticateUser` → `attachOrganizationId` → `requirePermission` (si aplica)

---

## 6. Problemas detectados

1. **GET /suppliers no existe:** El frontend tiene página `/suppliers` que llama `GET /suppliers`, pero no hay ruta ni controlador en el backend.
2. **Rutas sin requirePermission:** La mayoría de endpoints solo validan org, no permisos RBAC.
3. **RBAC_ENFORCE:** Si no está en `true`, requirePermission no aplica.
4. **organization en RBAC:** Se usa en rutas pero puede no estar en seed de role_permissions.
