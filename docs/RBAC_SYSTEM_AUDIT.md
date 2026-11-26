# RBAC System Audit — Technical Report

**Date:** 2025-03-07  
**Project:** Constructor de Contratos de Obra (TUVIA)  
**Scope:** Complete analysis of permissions, roles, and access control

---

## 1. DATABASE PERMISSIONS MODEL

### Prisma Schema — RolePermission Model

**Table:** `role_permissions` (mapped from `RolePermission`)

| Column       | Type    | Constraints | Description                    |
|-------------|---------|-------------|--------------------------------|
| id          | String  | @id, uuid   | Primary key                    |
| role        | String  | —           | Role name (admin, residente, compras) |
| resource    | String  | —           | Resource name                  |
| can_view    | Boolean | default: false | View permission             |
| can_create  | Boolean | default: false | Create permission           |
| can_edit    | Boolean | default: false | Edit permission             |
| can_delete  | Boolean | default: false | Delete permission           |
| can_approve | Boolean | default: false | Approve permission          |

**Unique index:** `@@unique([role, resource])`

**Relations:** None (standalone table)

**Prisma definition:**
```prisma
model RolePermission {
  id        String  @id @default(uuid())
  role      String
  resource  String
  canView   Boolean @default(false) @map("can_view")
  canCreate Boolean @default(false) @map("can_create")
  canEdit   Boolean @default(false) @map("can_edit")
  canDelete Boolean @default(false) @map("can_delete")
  canApprove Boolean @default(false) @map("can_approve")

  @@unique([role, resource])
  @@map("role_permissions")
}
```

### OrganizationUser — Role Storage

**Table:** `organization_users`

| Column         | Type   | Description                    |
|----------------|--------|--------------------------------|
| organizationId | UUID   | FK to organizations            |
| userId         | String | FK to users                    |
| role           | String | `owner`, `admin`, `residente`, `compras`, `member` |

**Unique:** `(organizationId, userId)`

Roles stored here: `owner`, `admin`, `residente`, `compras`, `member` (default).

### Existing Roles (Codebase)

| Role       | Source                    | Normalized to |
|------------|---------------------------|---------------|
| owner      | OrganizationUser.role     | admin         |
| admin      | OrganizationUser.role     | admin         |
| residente  | OrganizationUser.role     | residente     |
| compras    | OrganizationUser.role     | compras       |
| member     | OrganizationUser.role     | (no mapping)  |

**Permissions service resources:** `workers`, `payroll`, `attendance`, `orders`, `projects`, `reports`, `contracts`

---

## 2. BACKEND PERMISSION CHECKS

### Middleware Chain

All construction endpoints use:
1. `authenticateUser` — validates Supabase JWT, sets `req.user`
2. `attachOrganizationId` — reads X-Organization-Id or first org, sets `req.organizationId` and `req.role`

**Critical finding:** No middleware checks `req.role` or `RolePermission` for construction endpoints. Access is granted to any organization member.

### Endpoint Permission Matrix

| Method | Endpoint | Permission Required | Actual Check |
|--------|----------|----------------------|--------------|
| GET    | /projects | org membership | ✅ attachOrganizationId |
| POST   | /projects | org membership | ✅ attachOrganizationId |
| GET    | /projects/:id | org membership | ✅ attachOrganizationId |
| PATCH  | /projects/:id | org membership | ✅ attachOrganizationId |
| GET    | /projects/:projectId/costs | org membership | ✅ attachOrganizationId |
| GET    | /projects/:projectId/workers | org membership | ✅ attachOrganizationId |
| POST   | /projects/:projectId/workers | org membership | ✅ attachOrganizationId |
| GET    | /projects/:projectId/workers/available | org membership | ✅ attachOrganizationId |
| POST   | /projects/:projectId/workers/:workerId | org membership | ✅ attachOrganizationId |
| DELETE | /projects/:projectId/workers/:workerId | org membership | ✅ attachOrganizationId |
| GET    | /workers/:id | org membership | ✅ attachOrganizationId |
| PATCH  | /workers/:id | org membership | ✅ attachOrganizationId |
| DELETE | /workers/:id | org membership | ✅ attachOrganizationId |
| GET    | /projects/:projectId/attendance | org membership | ✅ attachOrganizationId |
| PUT    | /projects/:projectId/attendance | org membership | ✅ attachOrganizationId |
| GET    | /projects/:projectId/orders | org membership | ✅ attachOrganizationId |
| POST   | /projects/:projectId/orders | org membership | ✅ attachOrganizationId |
| PATCH  | /orders/:id/status | org membership | ✅ attachOrganizationId |
| POST   | /orders/:id/invoice | org membership | ✅ attachOrganizationId |
| POST   | /projects/:projectId/payroll/generate | org membership | ✅ attachOrganizationId |
| POST   | /projects/:projectId/payroll/replace | org membership | ✅ attachOrganizationId |
| GET    | /projects/:projectId/payroll | org membership | ✅ attachOrganizationId |
| GET    | /payroll/:id | org membership | ✅ attachOrganizationId |
| POST   | /payroll/:id/close | org membership | ✅ attachOrganizationId |
| GET    | /projects/:projectId/estimations | org membership | ✅ attachOrganizationId |
| POST   | /projects/:projectId/estimations | org membership | ✅ attachOrganizationId |
| GET    | /projects/:projectId/resident-summary | org membership | ✅ attachOrganizationId |
| GET    | /reports/projects/:id/financial-summary | org membership | ✅ attachOrganizationId |
| GET    | /permissions | org membership | ✅ attachOrganizationId |
| GET    | /permissions/me | org membership | ✅ attachOrganizationId |
| PATCH  | /permissions/:id | **admin only** | ✅ isAdmin(role) |

**Only PATCH /permissions/:id enforces role.** All other endpoints allow any org member.

### Role Checks in Backend

| Location | Check | Purpose |
|----------|-------|---------|
| permissions.controller.ts | `isAdmin(role)` | PATCH /permissions/:id — only admin can update |
| permissions.controller.ts | `isAdmin(role)` | GET /permissions — admin sees all, others see own role |

---

## 3. FRONTEND PERMISSION SYSTEM

### useUserRole (frontend/hooks/useUserRole.ts)

**Returns:** `role`, `organizationId`, `organizations`, `loading`, `error`, `refetch`

**Role source:** `GET /organizations/me` → first org's `role`  
**Normalization:** `owner` → `admin`

**Dev override:** `localStorage.devRole` overrides session role when set to `admin`, `residente`, or `compras`.

### usePermissions (frontend/hooks/useUserRole.ts — same file)

**Returns:** `role`, `loading`, and permission flags.

**Permission source:** `GET /permissions/me` → `RolePermission` records for user's role.

**Permission flags:**

| Flag | API Mapping | Fallback (when API empty) |
|------|-------------|---------------------------|
| canCreateProjects | projects.canCreate | role === "admin" |
| canViewFinancialDashboard | reports.canView | role === "admin" |
| canManageWorkers | workers.canCreate \|\| canEdit \|\| canDelete | admin \|\| residente |
| canManagePayroll | payroll.canCreate \|\| canEdit \|\| canDelete | role === "admin" |
| canViewProjects | projects.canView | true |
| canCreateOrders | orders.canCreate | admin \|\| residente |
| canManageAttendance | attendance.canCreate \|\| canEdit | admin \|\| residente |
| canViewOrders | orders.canView | true |
| canApproveOrders | orders.canApprove | admin \|\| compras |
| canUploadInvoices | orders.canApprove | admin \|\| compras |

**Computation:** `permissionsToFlags(apiPerms, role)` maps `RolePermission` rows by resource, then derives flags. Falls back to hardcoded values when API returns no permissions.

---

## 4. SIDEBAR ROLE LOGIC

### Menus per Role

| Role | Menu Items |
|------|------------|
| admin | Dashboard, Obras, Contrato rápido, Contrato avanzado, Mis contratos, Configuración |
| residente | Dashboard (resident), Obras, Personal, Asistencia, Pedidos (when firstProjectId exists) |
| compras | Dashboard, Obras, Pedidos, Proveedores (when firstProjectId exists) |

### Logic

- `role` from `usePermissions()` (includes devRole override)
- `firstProjectId` fetched from `GET /projects` for residente/compras
- `navItems = role === "residente" ? getResidentMenu(firstProjectId) : role === "compras" ? getComprasMenu(firstProjectId) : ADMIN_MENU`
- Logo href: residente → `/dashboard/resident`, else `/dashboard`

### Possible Bugs

1. **Compras without projects:** Shows only Dashboard, Obras, Proveedores. Proveedores links to `/suppliers` (may 404).
2. **Residente without projects:** Personal, Asistencia, Pedidos hidden — correct, but no message.
3. **effectiveRole vs role:** `logoHref` uses `effectiveRole` (devRole ?? role) but `navItems` uses `role` — potential mismatch if devRole is set but role hasn't loaded.
4. **Fallback when role is null:** `navItems` defaults to `ADMIN_MENU` — unauthenticated or loading users see full admin menu briefly.

---

## 5. PERMISSION GAPS

### Endpoints Missing Role-Based Checks

| Endpoint | Risk | Recommended Check |
|----------|------|--------------------|
| POST /projects | Any org member can create | canCreateProjects |
| PATCH /projects/:id | Any org member can edit | projects.canEdit |
| DELETE workers | No delete endpoint for workers at project level; DELETE /workers/:id exists | workers.canDelete |
| PATCH /workers/:id | Any org member can edit | workers.canEdit |
| DELETE /workers/:id | Any org member can delete | workers.canDelete |
| PUT /projects/:projectId/attendance | Any org member can upsert | attendance.canCreate \|\| canEdit |
| POST /projects/:projectId/orders | Any org member can create | orders.canCreate |
| PATCH /orders/:id/status | Any org member can approve | orders.canApprove (for status→approved) |
| POST /orders/:id/invoice | Any org member can upload | orders.canApprove |
| POST /projects/:projectId/payroll/generate | Any org member can generate | payroll.canCreate |
| POST /payroll/:id/close | Any org member can close | payroll.canEdit |
| POST /projects/:projectId/estimations | Any org member can upload | (residente or admin) |
| GET /reports/projects/:id/financial-summary | Any org member can view | reports.canView |

### Summary of Gaps

- **No project delete endpoint** — not exposed; create/patch only.
- **Workers:** Create, update, delete — no role check.
- **Attendance:** Upsert — no role check.
- **Orders:** Create, approve, upload invoice — no role check.
- **Payroll:** Generate, replace, close — no role check.
- **Estimations:** Create — no role check.
- **Reports:** Financial summary — no role check.

---

## 6. ROLE MATRIX (CURRENT)

| Action | Admin | Residente | Compras |
|--------|-------|-----------|---------|
| Create project | ✅ (UI) | ❌ (UI) | ❌ (UI) |
| Delete project | N/A | N/A | N/A |
| Edit project | ✅ (UI) | ✅ (UI) | ❌ (UI) |
| View workers | ✅ | ✅ | ✅ |
| Edit workers | ✅ (UI) | ✅ (UI) | ❌ (UI) |
| Delete workers | ✅ (UI) | ✅ (UI) | ❌ (UI) |
| Register attendance | ✅ (UI) | ✅ (UI) | ❌ (UI) |
| Generate payroll | ✅ (UI) | ❌ (UI) | ❌ (UI) |
| View payroll | ✅ (UI) | ❌ (UI) | ❌ (UI) |
| Create orders | ✅ (UI) | ✅ (UI) | ❌ (UI) |
| Approve orders | ✅ (UI) | ❌ (UI) | ✅ (UI) |
| Upload estimation | ✅ | ✅ | ❌ |
| View estimation | ✅ | ✅ | ❌ |
| Invite users | ❌ | ❌ | ❌ |
| Manage roles | ❌ | ❌ | ❌ |
| View financial dashboard | ✅ (UI) | ❌ (UI) | ❌ (UI) |
| Edit permissions | ✅ (backend) | ❌ (backend) | ❌ (backend) |

**Note:** "(UI)" = frontend hides/restricts; backend does not enforce. Backend allows all org members for construction endpoints.

---

## 7. ROLE MATRIX (RECOMMENDED)

### Proposed RBAC Model

| Action | Admin | Residente | Compras |
|--------|-------|-----------|---------|
| Create project | ✅ | ❌ | ❌ |
| Edit project | ✅ | ✅ | ❌ |
| Delete project | ✅ | ❌ | ❌ |
| View workers | ✅ | ✅ | ✅ |
| Create/edit/delete workers | ✅ | ✅ | ❌ |
| Register attendance | ✅ | ✅ | ❌ |
| Generate payroll | ✅ | ❌ | ❌ |
| View payroll | ✅ | ❌ | ❌ |
| Create orders | ✅ | ✅ | ❌ |
| Approve orders | ✅ | ❌ | ✅ |
| Upload invoice | ✅ | ❌ | ✅ |
| Upload estimation | ✅ | ✅ | ❌ |
| View estimation | ✅ | ✅ | ❌ |
| View financial reports | ✅ | ❌ | ❌ |
| Manage permissions | ✅ | ❌ | ❌ |
| Invite users | ✅ | ❌ | ❌ |

### Implementation Recommendations

1. **Backend middleware:** Add `requirePermission(resource, action)` that reads `req.role`, fetches `RolePermission`, and returns 403 if not allowed.
2. **Seed RolePermission:** Ensure DB has correct rows for admin, residente, compras.
3. **Action mapping:** Map HTTP methods to canCreate/canEdit/canDelete/canApprove.
4. **Consistency:** Align frontend guards with backend enforcement.

---

## 8. USER MANAGEMENT

### Current Support

| Feature | Supported | Notes |
|---------|-----------|-------|
| Invite users | ❌ | No invite flow; users self-register |
| Organization membership | ✅ | OrganizationUser links User ↔ Organization |
| Role per organization | ✅ | OrganizationUser.role |
| Multi-organization | ✅ | User can belong to multiple orgs |
| Switch organization | ✅ | X-Organization-Id header |

### Supabase Integration

- **Auth:** `authenticateUser` uses `supabase.auth.getUser(token)` with Bearer token.
- **Session:** Frontend uses `createClient()` from `@/lib/supabaseClient`; `apiClient` sends `session.access_token` in Authorization header.
- **No Supabase RLS:** Backend is Express; authorization is custom (organization membership only).
- **User creation:** Via Supabase Auth (sign up); no backend user creation for construction.

### Gaps

- No invite-by-email flow.
- No UI to add members to organization with role.
- No "manage roles" beyond permissions config (admin edits RolePermission, not OrganizationUser.role).
- Owner vs admin: both map to "admin" for permissions; owner is org creator.

---

## Summary

The system has a **RolePermission** model and frontend permission flags, but the **backend does not enforce role-based permissions** for construction endpoints. Any organization member can perform any action (create projects, delete workers, approve orders, etc.). The only backend role check is for `PATCH /permissions/:id` (admin only).

**Priority fixes:**
1. Add backend permission middleware using `RolePermission`.
2. Enforce role checks on all mutation endpoints.
3. Align frontend and backend permission logic.
4. Add user invitation and organization membership management.
