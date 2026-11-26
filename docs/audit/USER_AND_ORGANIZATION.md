# Users and organizations (audit)

## Authentication

- **Supabase Auth** issues tokens for end users.
- Backend **validates** identity and loads application **`User`** / profile as implemented (link by `user.id` / email).

Session handling is standard **Bearer / cookie** patterns as configured in the client; details belong in deployment docs.

---

## Organizations

- **`Organization`**: name, owner, plan type (SaaS limits), timestamps.  
- A user may belong to **multiple** organizations via **`OrganizationUser`**.

---

## Membership

- **`OrganizationUser`**: `(userId, organizationId, role)`.  
- **Unique** per `(organizationId, userId)`.

### Roles (typical)

| Role | Meaning |
|------|---------|
| **owner** | Created with the org; full control; normalized to **admin** for RBAC matrix. |
| **admin** | Full configuration and operations within the org (as allowed by `RolePermission`). |
| **residente** | Site / project-facing duties (estimations, resident dashboard, etc.—subject to permissions). |
| **compras** | Purchasing / orders workflows. |
| **member** | Default/low privilege unless permissions are extended in DB. |

Exact capabilities are **not** only the role string: they come from **`role_permissions`** rows for that normalized role.

---

## Invitations

- **`OrganizationInvitation`**: email, org, proposed role, token/expiry.  
- User may **list** pending invites by email (unauthenticated org header), **accept** or **decline** (creates `OrganizationUser` on accept).  
- Admins may **resend** / **delete** invites under org-scoped routes (with `attachOrganizationId`).

---

## Permissions per role

- Stored in **`role_permissions`**: one row per **`(role, resource)`** with five booleans.  
- Seeded defaults exist; admins may adjust via permissions UI/API where exposed.  
- **Actions:** `canView`, `canCreate`, `canEdit`, `canDelete`, `canApprove` (e.g. financial approval).  
- **Resources** include workers, payroll, orders, projects, contracts, financial, etc. (see `permissions.service.ts`).

**Enforcement:** `requirePermission` + **organization context**; neither replaces the other.

---

## Plans (SaaS)

- **`UserPlan`** tracks contract usage limits / tier for **quick** flows; **organization count** may be limited by plan when **creating** organizations.  
- Not central to tenant isolation; isolation is always **`organizationId`**.
