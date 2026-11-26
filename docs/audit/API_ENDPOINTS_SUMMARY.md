# Tuvia — API Endpoints Summary (Audit)

**Base**: server `PORT` (e.g. 10000 local). **Auth**: `Authorization: Bearer <JWT>`. **Org scope**: `X-Organization-Id` (optional if user has a default org).

Grouped by module. **Purpose** is behavioral, not implementation.

---

## Health

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/health` | Liveness / service name |

---

## User & plan

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/user/plan` | User SaaS plan (contract limits, usage) |

---

## Organizations

| Method | Route | Purpose |
|--------|--------|---------|
| POST | `/organizations` | Create organization |
| GET | `/organizations/me` | List current user’s organizations + role |
| GET | `/organizations/:id/export` | **Export org data JSON** (member) |
| DELETE | `/organizations/:id` | **Delete org** (owner/admin only) |
| GET | `/organization/:id/export` | **Alias** of export |
| DELETE | `/organization/:id` | **Alias** of delete |

---

## Organization users & invitations

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/organization/users` | List members (needs org edit permission) |
| PATCH | `/organization/users/:userId/role` | Change role |
| DELETE | `/organization/users/:userId` | Remove member |
| POST | `/organization/invite` | Invite by email |
| GET | `/organization/invitations/me` | Pending invites for logged-in user |
| POST | `/organization/invitations/:id/accept` | Accept invite |
| POST | `/organization/invitations/:id/decline` | Decline invite |
| POST | `/organization/invitations/:id/resend` | Resend (admin flow) |
| DELETE | `/organization/invitations/:id` | Cancel invite |

---

## Permissions (RBAC)

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/permissions` | List permissions (admin) or scoped |
| GET | `/permissions/me` | Current role’s permissions |
| PATCH | `/permissions/:id` | Update permission row (admin) |

---

## Projects

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/projects` | List projects in org |
| POST | `/projects` | Create project |
| GET | `/projects/:id` | Project detail |
| PATCH | `/projects/:id` | Update project |
| DELETE | `/projects/:id` | Delete project |
| GET | `/projects/:projectId/costs` | Cost summary |
| GET | `/projects/:projectId/financial-movements` | Ledger list for project |
| POST | `/projects/:projectId/income` | Register income (financial approve) |

---

## Estimations

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/projects/:projectId/estimations` | List estimations |
| POST | `/projects/:projectId/estimations` | Create estimation (+ optional PDF) |
| POST | `/projects/:projectId/estimations/:estimationId/mark-paid` | Mark paid (**financial canApprove**) |

---

## Resident dashboard

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/projects/:projectId/resident-summary` | Aggregated summary for residente UI |

---

## Workers

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/projects/:projectId/workers` | Workers assigned to project |
| GET | `/projects/:projectId/workers/available` | Org workers not on project |
| POST | `/projects/:projectId/workers` | Create worker + assign |
| POST | `/projects/:projectId/workers/:workerId` | Assign existing worker |
| DELETE | `/projects/:projectId/workers/:workerId` | Unassign |
| GET | `/workers` | All org workers |
| GET | `/workers/:id` | Worker detail |
| PATCH | `/workers/:id` | Update worker |
| DELETE | `/workers/:id` | Delete worker |
| GET | `/workers/:id/contracts` | Contracts linked to worker |
| POST | `/workers/:id/documents` | Upsert document (text/file base64) |

---

## Attendance

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/projects/:projectId/attendance` | Get attendance range |
| PUT | `/projects/:projectId/attendance` | Bulk upsert attendance |

---

## Payroll

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/payroll` | List payrolls (org-wide) |
| GET | `/payroll/:id` | Payroll detail + items |
| PATCH | `/payroll/:id/items` | Update line items (draft only) |
| POST | `/payroll/:id/close` | Close payroll |
| POST | `/payroll/:id/receipts/bulk` | Bulk PDF receipts |
| GET | `/payroll/:id/receipts` | Receipts metadata |
| GET | `/payroll/:id/receipt/:workerId` | Single receipt PDF |
| POST | `/projects/:projectId/payroll/generate` | Generate weekly payroll |
| POST | `/projects/:projectId/payroll/replace` | Replace existing payroll for week |
| GET | `/projects/:projectId/payroll` | List payrolls for project |

---

## Material orders

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/projects/:projectId/orders` | List orders |
| POST | `/projects/:projectId/orders` | Create order |
| GET | `/orders/:id` | Order detail |
| PATCH | `/orders/:id/status` | Change status (approve workflow) |
| POST | `/orders/:id/invoice` | Register purchase / invoice |
| DELETE | `/orders/:id` | Delete order |

---

## Subcontracts

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/projects/:projectId/subcontracts` | List for project |
| POST | `/projects/:projectId/subcontracts` | Create |
| GET | `/subcontracts/:id` | Detail |
| PATCH | `/subcontracts/:id` | Update |
| DELETE | `/subcontracts/:id` | Delete |
| POST | `/subcontracts/:id/payments` | Add payment |
| DELETE | `/subcontracts/:id/payments/:paymentId` | Remove payment |

---

## Reports

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/reports/projects/:id/financial-summary` | Financial summary for dashboards |

---

## Materials catalog

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/materials/search?q=…` | Search global material catalog |

---

## Suppliers

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/suppliers` | List |
| POST | `/suppliers` | Create |
| PATCH | `/suppliers/:id` | Update |
| DELETE | `/suppliers/:id` | Delete |

---

## Contracts (obra + labor)

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/contracts` | List user’s contracts |
| POST | `/contracts/preview` | Preview assembled text (no PDF) |
| POST | `/contracts/generate` | Generate single PDF + Storage + DB |
| POST | `/contracts/bulk` | Labor PDFs from payroll + persist rows |
| POST | `/contracts/templates/upload` | DOCX → HTML (custom template) |
| POST | `/contracts/templates` | Save custom template |
| GET | `/contracts/templates` | List org templates |

---

## Legal engine

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/legal/options` | Clause options by contract type |
| GET | `/legal/variables` | Variables for a clause |

---

## Quick contract

| Method | Route | Purpose |
|--------|--------|---------|
| GET | `/quick-contract/form` | Form definition |
| POST | `/quick-contract/preview` | Preview |
| POST | `/quick-contract/generate` | Generate quick contract PDF |

---

*For exhaustive tables and notes, see `/docs/API_ENDPOINTS.md`.*
