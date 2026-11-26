# RBAC and multi-tenancy (audit)

## RBAC model

Access is **role-based** and **resource-based**.

### Resources

Configurable rows in table **`role_permissions`**: each row is **`(role, resource)`** with boolean flags:

- `canView`, `canCreate`, `canEdit`, `canDelete`, `canApprove`

Resources in code include (non-exhaustive; see `permissions.service.ts`):  
`workers`, `payroll`, `attendance`, `orders`, `projects`, `subcontracts`, `estimations`, `reports`, `contracts`, `materials`, `organization`, `financial`.

### Roles used for permissions

Normalized roles for permission lookup: **`admin`**, **`residente`**, **`compras`**.  
The DB may store **`owner`** for the creating user; middleware maps **`owner` → `admin`** for permission checks.

Other strings (e.g. **`member`**) may exist in `OrganizationUser.role` but are not first-class in the permission matrix unless seeded.

### Enforcement

- Middleware **`requirePermission(resource, action)`** loads `RolePermission` for `normalizeRole(req.role)` and the given resource; denies if the flag is false (subject to env `RBAC_ENFORCE` / `RBAC_LOG_ONLY`).
- **Requires** `attachOrganizationId` first so `req.role` is set from **`OrganizationUser`** for the **active organization**.

RBAC governs **what** a user may do; tenant isolation governs **which organization’s data** is visible.

---

## Multi-tenancy: `organizationId`

### Request resolution

**`attachOrganizationId`** (Express):

1. Requires authenticated user (`req.user`).
2. Reads **`X-Organization-Id`** or query `organizationId`; if absent, may use the user’s first **`OrganizationUser`** row.
3. Verifies **`OrganizationUser`** exists for `(userId, organizationId)`.
4. Sets **`req.organizationId`**, **`req.role`**, then continues the chain inside **AsyncLocalStorage** so downstream code shares one active org per request.

### Prisma middleware (organization scope)

A **Prisma `$use` middleware** registers on the shared `PrismaClient`:

- For defined **tenant models** with mandatory **`organizationId`**, it **injects** `where: { organizationId }` (AND-combined with any existing `where`).
- If there is **no** organization context and **no** explicit bypass, it throws **`OrganizationContextRequiredError`**.

**Scoped models (typical):**  
`ContractTemplateCustom`, `OrganizationUser`, `OrganizationInvitation`, `Project`, `FinancialMovement`, `Worker`, `Supplier`.

**Excluded example:** **`Contract`** — `organizationId` is optional (legacy paths); not auto-scoped the same way.

**Not covered:** raw SQL **`$queryRaw` / `$executeRaw`** — callers must enforce org filters manually.

### Bypass cases

**`runWithBypassOrganizationScope(() => …)`** is used when the code **must** query across tenants or before an org is selected, e.g.:

- Internal queries inside **`attachOrganizationId`** (membership lookup).
- **`POST /organizations`**, **`GET /organizations/me`** (list orgs for user).
- Invitation flows **without** org header: accept / decline / list pending by email.
- Export/delete organization after manual membership checks (then **`runWithOrganizationContext(orgId, …)`** for bulk work).

Bypass is **explicit** and should remain rare and reviewable.

---

## Risks addressed

| Risk | Mitigation |
|------|------------|
| Cross-tenant reads/writes via forgotten `where` | Prisma middleware adds `organizationId` for scoped models on standard operations. |
| Wrong org header | Membership check in `attachOrganizationId` before trusting `X-Organization-Id`. |
| Role escalation | RBAC table + `requirePermission`; owner normalized to admin for matrix lookup. |

**Residual risks:** raw SQL, external scripts using a Prisma client **without** the middleware, or new models missing from the scoped set must be reviewed in code review and kept in sync with `ORGANIZATION_PRISMA_SCOPE` (see repo `docs/ORGANIZATION_PRISMA_SCOPE.md`).
