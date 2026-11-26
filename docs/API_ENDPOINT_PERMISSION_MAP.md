# API Endpoint Permission Map

**Date:** 2025-03-07  
**Purpose:** Document all API endpoints and their intended RBAC permissions before implementing enforcement.  
**Status:** Documentation only — no code changes.

---

## Summary: Endpoints Without Permission Checks

**All endpoints below (except PATCH /permissions/:id) have NO role-based permission checks.**  
They only enforce: `authenticateUser` + `attachOrganizationId` (organization membership).  
Any authenticated member of the organization can perform any action.

---

## 1. Projects Module

**Base path:** `/projects`  
**Mount:** `app.use('/projects', ...)`

| Method | Path | Description | Current Middleware | Recommended Permission | Has RBAC? |
|--------|------|-------------|--------------------|------------------------|-----------|
| GET | /projects | List all projects for organization | authenticateUser, attachOrganizationId | projects.canView | No |
| POST | /projects | Create new project | authenticateUser, attachOrganizationId | projects.canCreate | No |
| GET | /projects/:id | Get single project | authenticateUser, attachOrganizationId | projects.canView | No |
| PATCH | /projects/:id | Update project | authenticateUser, attachOrganizationId | projects.canEdit | No |
| GET | /projects/:projectId/costs | Get project cost summary | authenticateUser, attachOrganizationId | projects.canView (or reports.canView) | No |
| GET | /projects/:projectId/cost-history | Weekly cost history (ledger: payroll, materials, subcontracts) | authenticateUser, attachOrganizationId | projects.canView (or reports.canView) | No |
| GET | /projects/:projectId/resident-summary | Resident dashboard summary (project, estimations, alerts, weather) | authenticateUser, attachOrganizationId | projects.canView | No |

**Note:** There is no `DELETE /projects/:id` endpoint. Project deletion is not implemented.

---

## 2. Workers Module

**Project-scoped base:** `/projects`  
**Worker-level base:** `/workers`  
**Mount:** `app.use('/projects', projectWorkersRouter)` and `app.use('/workers', workersRouter)`

| Method | Path | Description | Current Middleware | Recommended Permission | Has RBAC? |
|--------|------|-------------|--------------------|------------------------|-----------|
| GET | /projects/:projectId/workers | List workers assigned to project | authenticateUser, attachOrganizationId | workers.canView | No |
| GET | /projects/:projectId/workers/available | List available workers for assignment | authenticateUser, attachOrganizationId | workers.canView | No |
| POST | /projects/:projectId/workers | Create worker (org-level) and optionally assign to project | authenticateUser, attachOrganizationId | workers.canCreate | No |
| POST | /projects/:projectId/workers/:workerId | Assign worker to project | authenticateUser, attachOrganizationId | workers.canCreate (or workers.canEdit) | No |
| DELETE | /projects/:projectId/workers/:workerId | Unassign worker from project | authenticateUser, attachOrganizationId | workers.canEdit (or workers.canDelete) | No |
| GET | /workers/:id | Get single worker | authenticateUser, attachOrganizationId | workers.canView | No |
| PATCH | /workers/:id | Update worker | authenticateUser, attachOrganizationId | workers.canEdit | No |
| DELETE | /workers/:id | Delete worker | authenticateUser, attachOrganizationId | workers.canDelete | No |

---

## 3. Attendance Module

**Base path:** `/projects`  
**Mount:** `app.use('/projects', projectAttendanceRouter)`

| Method | Path | Description | Current Middleware | Recommended Permission | Has RBAC? |
|--------|------|-------------|--------------------|------------------------|-----------|
| GET | /projects/:projectId/attendance | Get attendance for project (by week) | authenticateUser, attachOrganizationId | attendance.canView | No |
| PUT | /projects/:projectId/attendance | Upsert attendance records for a week | authenticateUser, attachOrganizationId | attendance.canCreate, attendance.canEdit | No |

---

## 4. Orders Module

**Project-scoped base:** `/projects`  
**Order-level base:** `/orders`  
**Mount:** `app.use('/projects', projectOrdersRouter)` and `app.use('/orders', ordersRouter)`

| Method | Path | Description | Current Middleware | Recommended Permission | Has RBAC? |
|--------|------|-------------|--------------------|------------------------|-----------|
| GET | /projects/:projectId/orders | List material orders for project | authenticateUser, attachOrganizationId | orders.canView | No |
| POST | /projects/:projectId/orders | Create material order | authenticateUser, attachOrganizationId | orders.canCreate | No |
| PATCH | /orders/:id/status | Update order status (pending→approved→purchased→invoiced) | authenticateUser, attachOrganizationId | orders.canApprove (for approve) | No |
| POST | /orders/:id/invoice | Add invoice to order | authenticateUser, attachOrganizationId | orders.canApprove | No |

---

## 5. Payroll Module

**Project-scoped base:** `/projects`  
**Payroll-level base:** `/payroll`  
**Mount:** `app.use('/projects', projectPayrollRouter)` and `app.use('/payroll', payrollRouter)`

| Method | Path | Description | Current Middleware | Recommended Permission | Has RBAC? |
|--------|------|-------------|--------------------|------------------------|-----------|
| POST | /projects/:projectId/payroll/generate | Generate payroll for a week | authenticateUser, attachOrganizationId | payroll.canCreate | No |
| POST | /projects/:projectId/payroll/replace | Replace/recalculate payroll | authenticateUser, attachOrganizationId | payroll.canEdit | No |
| GET | /projects/:projectId/payroll | List payrolls for project | authenticateUser, attachOrganizationId | payroll.canView | No |
| GET | /payroll/:id | Get single payroll | authenticateUser, attachOrganizationId | payroll.canView | No |
| POST | /payroll/:id/generate-contracts | Bulk generate worker contracts from template | authenticateUser, attachOrganizationId, ensureUserPlan, planGuardContracts | payroll.canEdit + contracts.canCreate | No |
| POST | /payroll/:id/close | Close payroll (finalize) | authenticateUser, attachOrganizationId | payroll.canEdit | No |

---

## 6. Estimations Module

**Base path:** `/projects`  
**Mount:** `app.use('/projects', estimationsRouter)` (mounted before projectsRoutes)

| Method | Path | Description | Current Middleware | Recommended Permission | Has RBAC? |
|--------|------|-------------|--------------------|------------------------|-----------|
| GET | /projects/:projectId/estimations | List estimations for project | authenticateUser, attachOrganizationId | (estimation view — no resource in RolePermission; suggest projects.canView or add estimations) | No |
| POST | /projects/:projectId/estimations | Create estimation (resident upload) | authenticateUser, attachOrganizationId | (estimation create — suggest new resource or projects.canEdit) | No |

**Note:** `estimations` is not a resource in the current RolePermission schema. Consider adding it or mapping to `projects`.

---

## 7. Reports Module

**Base path:** `/reports`  
**Mount:** `app.use('/reports', reportsRoutes)`

| Method | Path | Description | Current Middleware | Recommended Permission | Has RBAC? |
|--------|------|-------------|--------------------|------------------------|-----------|
| GET | /reports/financial-dashboard | Organization financial dashboard | authenticateUser, attachOrganizationId, requirePermission | reports.canView | **Yes** |
| GET | /reports/projects/:id/financial-summary | Financial summary (budget, materials, labor, margin) | authenticateUser, attachOrganizationId, requirePermission | reports.canView | **Yes** |

---

## 8. Permissions Module

**Base path:** `/permissions`  
**Mount:** `app.use('/permissions', permissionsRouter)`

| Method | Path | Description | Current Middleware | Recommended Permission | Has RBAC? |
|--------|------|-------------|--------------------|------------------------|-----------|
| GET | /permissions | List all role permissions (admin) or current role permissions | authenticateUser, attachOrganizationId, requirePermission | organization.canView | **Yes** |
| GET | /permissions/me | Get current user's role permissions | authenticateUser, attachOrganizationId, requirePermission | organization.canView | **Yes** |
| PATCH | /permissions/:id | Update a permission (config UI) | authenticateUser, attachOrganizationId, requirePermission | organization.canEdit | **Yes** (also isAdmin in controller) |

---

## Resource-to-Permission Mapping (Recommended)

| Resource | canView | canCreate | canEdit | canDelete | canApprove |
|----------|---------|-----------|---------|-----------|------------|
| projects | GET list, GET single, GET costs, GET cost-history, GET resident-summary | POST | PATCH | — | — |
| workers | GET list, GET available, GET single | POST create, POST assign | PATCH, DELETE unassign | DELETE worker | — |
| attendance | GET | PUT (upsert) | PUT | — | — |
| orders | GET list | POST create | — | — | PATCH status, POST invoice |
| payroll | GET list, GET single | POST generate | POST replace, POST close | — | — |
| reports | GET financial-summary | — | — | — | — |
| (permissions) | GET, GET /me | — | PATCH (admin only) | — | — |

---

## Endpoints by Permission Check Status

### Has at least partial RBAC
- `PATCH /permissions/:id` — requires `isAdmin(role)` in controller

### No RBAC (organization membership only)
- All other endpoints listed above

---

## Other Modules (Out of Scope for Construction RBAC)

| Module | Endpoints | Notes |
|--------|-----------|-------|
| organizations | POST /, GET /me | Auth only; no org-scoped RBAC |
| contracts | GET / (lista por `organizationId`), GET /variables, GET /:id/download, POST /preview, POST /generate, POST /generate-from-template, POST /bulk, POST /regenerate/:id | Auth + `attachOrganizationId` en GET / y download; plan guards |
| quick-contract | GET /form, POST /preview, POST /generate | Auth + plan guards |
| legal | GET /options, GET /variables | Auth on /options; /variables has no auth |
| materials | GET /search | authenticateUser, attachOrganizationId, requirePermission (`materials.canView`) |
| user | GET /plan | Auth only |

---

## Next Steps for RBAC Implementation

1. Create middleware `requirePermission(resource, action)` that reads `req.role` and checks `RolePermission` table.
2. Apply middleware to each endpoint per the "Recommended Permission" column.
3. Add `estimations` resource to RolePermission if needed, or map to `projects`.
4. Ensure seed/migration populates RolePermission for admin, residente, compras.
5. Add `projects.canDelete` and `DELETE /projects/:id` if project deletion is required.
