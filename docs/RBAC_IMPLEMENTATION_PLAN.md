# RBAC Implementation Plan

**Date:** 2025-03-07  
**Project:** Constructor de Contratos de Obra (TUVIA)  
**Purpose:** Safe implementation plan for backend RBAC enforcement using the RolePermission table.

---

## 1. CURRENT SYSTEM SUMMARY

### Authentication

- **Provider:** Supabase Auth
- **Mechanism:** JWT in `Authorization: Bearer <token>` header
- **Middleware:** `authenticateUser`
  - Validates JWT via `supabase.auth.getUser(token)`
  - Sets `req.user` with authenticated user
  - Returns 401 if token missing, invalid, or expired

### Organization Check

- **Middleware:** `attachOrganizationId`
  - Reads `X-Organization-Id` header or `organizationId` query param
  - Falls back to user's first organization membership
  - Queries `OrganizationUser` to verify membership
  - Sets `req.organizationId` and `req.role` on the request
  - Returns 403 if user has no organization or is not a member of the requested org

### Role Source

- **Table:** `organization_users`
- **Field:** `role` (String)
- **Values:** `owner`, `admin`, `residente`, `compras`, `member`
- **Normalization:** `owner` → `admin` in permissions logic

### Current Enforcement

**Only organization membership is enforced.** Any authenticated user belonging to the organization can:

- Create, read, update projects
- Manage workers (create, assign, unassign, update, delete)
- Manage attendance
- Create orders, approve orders, add invoices
- Generate and close payroll
- Create estimations
- View financial reports

The `RolePermission` table exists and is used by the config UI and frontend `usePermissions`, but the backend does **not** check it. Access is effectively "all or nothing" per organization.

---

## 2. RBAC GOAL

**Objective:** Introduce role-based permission enforcement using the `RolePermission` table without breaking existing behavior.

**Principles:**

1. **Incremental rollout** — Add checks gradually; never block previously working flows until permissions are correctly seeded.
2. **Backward compatibility** — Admins and owners should retain full access.
3. **Configuration-driven** — Permissions read from `RolePermission` table; config UI can adjust without code deploy.
4. **Graceful degradation** — If RolePermission data is missing or inconsistent, define clear fallback behavior.

---

## 3. PERMISSION MODEL

### Resources (RolePermission.resource)

| Resource   | Description                        | In RESOURCES const? |
|-----------|------------------------------------|----------------------|
| projects  | Projects, costs, resident-summary | Yes                  |
| workers   | Workers, assignments               | Yes                  |
| attendance| Worker attendance                  | Yes                  |
| orders    | Material orders, status, invoices  | Yes                  |
| payroll   | Payroll generation, close         | Yes                  |
| reports   | Financial summary                  | Yes                  |
| contracts | Contract generation (SaaS plan)    | Yes                  |
| estimations | Resident estimation uploads      | **No** — consider adding |

**Note:** `estimations` is not in the permissions service `RESOURCES`. Either add it or map estimation actions to `projects.canEdit` / `projects.canCreate`.

### Actions

| Action     | Field in RolePermission | Typical HTTP mapping              |
|------------|-------------------------|-----------------------------------|
| canView    | can_view                | GET (list, single, costs, reports)|
| canCreate  | can_create              | POST (create project, worker, order, payroll, estimation) |
| canEdit    | can_edit                | PATCH, PUT (update, upsert, replace, close) |
| canDelete  | can_delete              | DELETE                             |
| canApprove | can_approve             | PATCH order status, POST invoice   |

### HTTP Method → Action Mapping

| Method | Primary Action | Special Cases |
|--------|----------------|---------------|
| GET    | canView        | —             |
| POST   | canCreate      | Order approve/invoice → canApprove |
| PUT    | canEdit        | —             |
| PATCH  | canEdit        | Order status → canApprove |
| DELETE | canDelete      | —             |

---

## 4. MIDDLEWARE DESIGN

### Signature

```
requirePermission(resource: string, action: 'canView' | 'canCreate' | 'canEdit' | 'canDelete' | 'canApprove')
```

### Inputs

- `req.role` — Set by `attachOrganizationId` from `OrganizationUser.role`
- `req.organizationId` — Set by `attachOrganizationId`

**Prerequisite:** `requirePermission` must run **after** `attachOrganizationId`.

### Flow (Pseudo-code)

```
function requirePermission(resource, action):
  1. role = req.role
  2. if role is undefined or empty:
       return 403 "No role in organization"
  3. normalizedRole = normalizeRole(role)  // owner → admin
  4. if FALLBACK: admin always allowed:
       if normalizedRole === 'admin':
         return next()
  5. perm = await prisma.rolePermission.findFirst({
       where: { role: normalizedRole, resource }
     })
  6. if perm is null:
       return 403 "Permission not configured" (or use fallback)
  7. if perm[action] === false:
       return 403 "Permission denied"
  8. next()
```

### Options and Modes

- **Log-only mode:** If `RBAC_LOG_ONLY=true`, perform the check but never return 403; log "would deny" instead.
- **Skip-if-missing:** If no RolePermission row exists for (role, resource), either allow (risky) or deny (safe). Recommend: deny unless admin.
- **Cache:** Consider caching RolePermission rows per role to avoid N+1 queries (optional optimization).

---

## 5. SAFE DEPLOYMENT STRATEGY

### Step 1: Create middleware without attaching

- Implement `requirePermission(resource, action)`.
- Add unit tests.
- Do not attach to any route.
- Deploy. No behavior change.

### Step 2: Add logging mode

- Add env var `RBAC_ENFORCE=false` (default) and `RBAC_LOG_ONLY=true`.
- When `RBAC_LOG_ONLY=true`, run permission checks and log results but never block.
- Attach middleware to a few non-critical GET routes (e.g. `/permissions/me`).
- Verify logs show correct allow/deny decisions.
- Deploy. No user-visible change.

### Step 3: Enable enforcement on mutation endpoints only

- Set `RBAC_ENFORCE=true` (or remove default false).
- Attach `requirePermission` only to **mutation** endpoints first:
  - POST, PATCH, PUT, DELETE
- Keep GET endpoints without permission checks initially (or add with very permissive seed).
- Ensure RolePermission seed has correct data for admin, residente, compras.
- Deploy. Monitor for 403s.

### Step 4: Expand enforcement to read endpoints

- Add `requirePermission(resource, 'canView')` to GET endpoints.
- Verify residente/compras can still access intended resources.
- Deploy.

### Step 5: Full enforcement

- All endpoints protected.
- Remove or phase out `RBAC_LOG_ONLY`.
- Document final permission matrix.

---

## 6. ROUTE INTEGRATION PLAN

### Projects

| Method | Path | Middleware to add |
|--------|------|-------------------|
| GET | /projects | requirePermission('projects', 'canView') |
| POST | /projects | requirePermission('projects', 'canCreate') |
| GET | /projects/:id | requirePermission('projects', 'canView') |
| PATCH | /projects/:id | requirePermission('projects', 'canEdit') |
| GET | /projects/:projectId/costs | requirePermission('projects', 'canView') |
| GET | /projects/:projectId/resident-summary | requirePermission('projects', 'canView') |

### Workers

| Method | Path | Middleware to add |
|--------|------|-------------------|
| GET | /projects/:projectId/workers | requirePermission('workers', 'canView') |
| GET | /projects/:projectId/workers/available | requirePermission('workers', 'canView') |
| POST | /projects/:projectId/workers | requirePermission('workers', 'canCreate') |
| POST | /projects/:projectId/workers/:workerId | requirePermission('workers', 'canCreate') |
| DELETE | /projects/:projectId/workers/:workerId | requirePermission('workers', 'canEdit') |
| GET | /workers/:id | requirePermission('workers', 'canView') |
| PATCH | /workers/:id | requirePermission('workers', 'canEdit') |
| DELETE | /workers/:id | requirePermission('workers', 'canDelete') |

### Attendance

| Method | Path | Middleware to add |
|--------|------|-------------------|
| GET | /projects/:projectId/attendance | requirePermission('attendance', 'canView') |
| PUT | /projects/:projectId/attendance | requirePermission('attendance', 'canEdit') |

### Orders

| Method | Path | Middleware to add |
|--------|------|-------------------|
| GET | /projects/:projectId/orders | requirePermission('orders', 'canView') |
| POST | /projects/:projectId/orders | requirePermission('orders', 'canCreate') |
| PATCH | /orders/:id/status | requirePermission('orders', 'canApprove') |
| POST | /orders/:id/invoice | requirePermission('orders', 'canApprove') |

### Payroll

| Method | Path | Middleware to add |
|--------|------|-------------------|
| POST | /projects/:projectId/payroll/generate | requirePermission('payroll', 'canCreate') |
| POST | /projects/:projectId/payroll/replace | requirePermission('payroll', 'canEdit') |
| GET | /projects/:projectId/payroll | requirePermission('payroll', 'canView') |
| GET | /payroll/:id | requirePermission('payroll', 'canView') |
| POST | /payroll/:id/close | requirePermission('payroll', 'canEdit') |

### Estimations

| Method | Path | Middleware to add |
|--------|------|-------------------|
| GET | /projects/:projectId/estimations | requirePermission('projects', 'canView') or estimations.canView |
| POST | /projects/:projectId/estimations | requirePermission('projects', 'canEdit') or estimations.canCreate |

**Note:** If `estimations` resource is added to RolePermission, use it. Otherwise map to `projects`.

### Reports

| Method | Path | Middleware to add |
|--------|------|-------------------|
| GET | /reports/projects/:id/financial-summary | requirePermission('reports', 'canView') |

### Permissions

| Method | Path | Middleware to add |
|--------|------|-------------------|
| GET | /permissions | Already checks isAdmin in controller — optional: requirePermission or keep as-is |
| GET | /permissions/me | Any org member; no RBAC change needed |
| PATCH | /permissions/:id | Already checks isAdmin — keep; optional: add requirePermission for consistency |

---

## 7. FALLBACK STRATEGY

### Admin bypass

- **Rule:** `owner` and `admin` roles always bypass permission checks.
- **Rationale:** Ensures admins can always fix misconfigurations and access config UI.
- **Implementation:** Check `normalizedRole === 'admin'` before querying RolePermission; if true, call `next()` immediately.

### Missing RolePermission row

- **Option A (strict):** Deny if no row exists for (role, resource). Safer; forces explicit configuration.
- **Option B (lenient):** Allow if no row exists. Risky; could expose resources if seed is incomplete.
- **Recommendation:** Option A. Ensure seed/migration populates all (role, resource) combinations before enabling enforcement.

### Role not in RolePermission (e.g. `member`)

- Normalize unknown roles: either treat as most restrictive or deny.
- **Recommendation:** If role is not admin/residente/compras, deny by default (or map `member` to minimal permissions if needed).

### Env toggle

- **RBAC_ENFORCE**
  - `false`: Skip all requirePermission checks; behave as today.
  - `true`: Enforce.
- Use for emergency rollback without code deploy.

---

## 8. TESTING PLAN

### Test setup

- Ensure RolePermission seed has correct data:
  - admin: full access on all resources
  - residente: projects.canView, workers.canView/create/edit, attendance.canView/create/edit, orders.canView/create, payroll.canView, reports.canView (optional), estimations (via projects)
  - compras: projects.canView, orders.canView/approve, workers.canView (optional)

### Test cases

| Scenario | Role | Action | Expected |
|----------|------|--------|----------|
| Admin create project | admin | POST /projects | 201 |
| Admin delete worker | admin | DELETE /workers/:id | 200 |
| Admin approve order | admin | PATCH /orders/:id/status | 200 |
| Admin generate payroll | admin | POST /projects/:id/payroll/generate | 200 |
| Admin edit permission | admin | PATCH /permissions/:id | 200 |
| Residente list projects | residente | GET /projects | 200 |
| Residente create order | residente | POST /projects/:id/orders | 201 |
| Residente approve order | residente | PATCH /orders/:id/status | 403 |
| Residente generate payroll | residente | POST /projects/:id/payroll/generate | 403 |
| Residente view workers | residente | GET /projects/:id/workers | 200 |
| Residente create worker | residente | POST /projects/:id/workers | 201 |
| Compras list orders | compras | GET /projects/:id/orders | 200 |
| Compras approve order | compras | PATCH /orders/:id/status | 200 |
| Compras create order | compras | POST /projects/:id/orders | 403 |
| Compras generate payroll | compras | POST /projects/:id/payroll/generate | 403 |

### Regression tests

- Run existing E2E / integration tests with each role (admin, residente, compras).
- Verify no 403s for previously allowed flows after seed is correct.
- Test RBAC_ENFORCE=false ensures no permission checks run.

---

## Appendix: Recommended RolePermission Seed (Reference)

| Role | Resource | canView | canCreate | canEdit | canDelete | canApprove |
|------|----------|---------|-----------|---------|-----------|------------|
| admin | projects | ✓ | ✓ | ✓ | ✓ | — |
| admin | workers | ✓ | ✓ | ✓ | ✓ | — |
| admin | attendance | ✓ | ✓ | ✓ | — | — |
| admin | orders | ✓ | ✓ | — | — | ✓ |
| admin | payroll | ✓ | ✓ | ✓ | — | — |
| admin | reports | ✓ | — | — | — | — |
| residente | projects | ✓ | — | — | — | — |
| residente | workers | ✓ | ✓ | ✓ | — | — |
| residente | attendance | ✓ | ✓ | ✓ | — | — |
| residente | orders | ✓ | ✓ | — | — | — |
| residente | payroll | ✓ | — | — | — | — |
| residente | reports | — | — | — | — | — |
| compras | projects | ✓ | — | — | — | — |
| compras | workers | ✓ | — | — | — | — |
| compras | orders | ✓ | — | — | — | ✓ |

---

## Document History

| Date | Author | Change |
|------|--------|--------|
| 2025-03-07 | — | Initial implementation plan |
