# TUVIA — Backend API (Technical Documentation)

## Overview

Express.js backend with Prisma ORM, Supabase Auth (JWT validation), multi-tenant organization context, and RBAC. All protected routes require `Authorization: Bearer <JWT>` and optionally `X-Organization-Id`.

---

## Base URL

- **Local:** `http://localhost:3000` (or `PORT` env)
- **Production:** `https://tuvia-api.onrender.com`

---

## Authentication

| Header | Required | Description |
|--------|----------|-------------|
| Authorization | Yes (protected) | `Bearer <Supabase JWT>` |
| X-Organization-Id | No | Org context; falls back to user's first org |

**Middleware:** `authenticateUser` → validates JWT via `supabase.auth.getUser(token)`  
**Middleware:** `attachOrganizationId` → sets `req.organizationId` from header or first membership

---

## Route Mount Order (app.ts)

```
GET  /health
/contracts
/legal
/quick-contract
/user
/projects  (estimations, resident, projects, workers, orders, attendance, payroll, subcontracts)
/workers
/orders
/subcontracts
/payroll
/reports
/organizations
/organization  (invitations, users)
/materials
/permissions
/suppliers
```

---

## Module Structure

```
backend/src/
├── app.ts                    # Express app, CORS, route mounting
├── core/
│   ├── auth/auth.middleware.ts
│   ├── db/prisma.ts
│   ├── organizations/organization.middleware.ts
│   ├── plans/ensureUserPlan.ts, planGuard.ts
│   ├── supabase/client.ts
│   └── middleware/requirePermission.ts
├── modules/
│   ├── contracts/            # Contract generation, templates
│   ├── legal/                # Clauses, variables
│   ├── quick-contract/       # Quick contract flow
│   ├── user/                 # User plan
│   ├── organizations/       # Org CRUD
│   ├── organization/        # Users, invitations
│   ├── construction/       # Projects, workers, attendance, payroll, orders, reports, subcontracts, estimations, resident
│   ├── materials/           # Catalog search
│   ├── permissions/        # RBAC
│   ├── suppliers/          # Supplier CRUD
│   └── pdf/                # PDF services
└── system/
    └── bootstrapSystem.ts
```

---

## Endpoints Reference

### Health

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /health | No | Health check |

**Response:** `{ status: 'ok', service: 'constructor-contratos-obra' }`

---

### Contracts

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /contracts | Yes | List contracts |
| POST | /contracts/preview | Yes | Preview text (no PDF) |
| POST | /contracts/generate | Yes | Generate single PDF |
| POST | /contracts/generate-from-template | Yes | Plantilla custom (`type=contract`) + `workerId` + `projectId` → PDF + registro `custom_template` |
| POST | /contracts/bulk | Yes | Bulk labor contracts |

**Templates (nested):**
| POST | /contracts/templates/upload | Yes | DOCX → HTML, variables |
| POST | /contracts/templates | Yes | Save custom template (`type`: `contract` \| `receipt`, default `contract`) |
| GET | /contracts/templates | Yes | List templates; query `?type=contract` (default), `receipt`, or `all` |

---

### Legal

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /legal/options | Yes | Options by contractType, clientType |
| GET | /legal/variables | No | Variables by clauseCode |

---

### Quick Contract

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /quick-contract/form | No | Form fields |
| POST | /quick-contract/preview | Yes | Preview |
| POST | /quick-contract/generate | Yes | Generate PDF |

---

### User

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /user/plan | Yes | User plan (contractsUsed, contractsLimit) |

---

### Organizations

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /organizations | Yes | Create organization |
| GET | /organizations/me | Yes | My organizations |

---

### Organization (Users, Invitations)

| Method | Path | Auth | RBAC | Description |
|--------|------|------|------|-------------|
| GET | /organization/users | Yes | canEdit | List org users |
| PATCH | /organization/users/:userId/role | Yes | canEdit | Update role |
| DELETE | /organization/users/:userId | Yes | canEdit | Remove user |
| POST | /organization/invite | Yes | canEdit | Invite by email |

---

### Permissions (RBAC)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /permissions | Yes | All (admin) or role |
| GET | /permissions/me | Yes | Current role permissions |
| PATCH | /permissions/:id | Yes | Update (admin) |

---

### Projects

| Method | Path | Auth | RBAC | Description |
|--------|------|------|------|-------------|
| GET | /projects | Yes | - | List projects |
| POST | /projects | Yes | projects canCreate | Create project |
| GET | /projects/:id | Yes | - | Get project |
| GET | /projects/:projectId/costs | Yes | - | Project costs |
| PATCH | /projects/:id | Yes | - | Update project |
| DELETE | /projects/:id | Yes | projects canDelete | Delete project |

---

### Estimations

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /projects/:projectId/estimations | Yes | List estimations |
| POST | /projects/:projectId/estimations | Yes | Create estimation |

---

### Resident

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /projects/:projectId/resident-summary | Yes | Resident dashboard summary |

---

### Workers

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /projects/:projectId/workers | Yes | List project workers |
| GET | /projects/:projectId/workers/available | Yes | Available workers |
| POST | /projects/:projectId/workers | Yes | Create worker |
| POST | /projects/:projectId/workers/:workerId | Yes | Assign worker |
| DELETE | /projects/:projectId/workers/:workerId | Yes | Unassign worker |
| GET | /workers/:id | Yes | Get worker |
| PATCH | /workers/:id | Yes | Update worker |
| DELETE | /workers/:id | Yes | Delete worker |
| POST | /workers/:id/documents | Yes | Upsert document |

---

### Material Orders

| Method | Path | Auth | RBAC | Description |
|--------|------|------|------|-------------|
| GET | /projects/:projectId/orders | Yes | - | List orders |
| POST | /projects/:projectId/orders | Yes | orders canCreate | Create order |
| GET | /orders/:id | Yes | - | Get order |
| PATCH | /orders/:id/status | Yes | orders canApprove | Update status |
| POST | /orders/:id/invoice | Yes | - | Register purchase |

---

### Attendance

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /projects/:projectId/attendance | Yes | Get attendance (query: weekStart) |
| PUT | /projects/:projectId/attendance | Yes | Save attendance |

---

### Payroll

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /projects/:projectId/payroll/generate | Yes | Generate payroll |
| POST | /projects/:projectId/payroll/replace | Yes | Replace payroll |
| GET | /projects/:projectId/payroll | Yes | List payrolls |
| GET | /payroll | Yes | List all payrolls |
| GET | /payroll/:id | Yes | Get payroll |
| PATCH | /payroll/:id/items | Yes | Update items (draft) |
| POST | /payroll/:id/close | Yes | Close payroll |
| GET | /payroll/:id/receipt/:workerId | Yes | Single receipt PDF |
| GET | /payroll/:id/receipts | Yes | All receipts PDF |
| POST | /payroll/:id/receipts/bulk | Yes | Bulk receipts PDF |

---

### Subcontracts

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /projects/:projectId/subcontracts | Yes | List subcontracts |
| POST | /projects/:projectId/subcontracts | Yes | Create subcontract |
| GET | /subcontracts/:id | Yes | Get subcontract |
| PATCH | /subcontracts/:id | Yes | Update subcontract |
| DELETE | /subcontracts/:id | Yes | Delete subcontract |
| POST | /subcontracts/:id/payments | Yes | Add payment |
| DELETE | /subcontracts/:id/payments/:paymentId | Yes | Delete payment |

---

### Reports

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /reports/projects/:id/financial-summary | Yes | Financial summary |

---

### Materials

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /materials/search?q=... | No | Search catalog |

---

### Suppliers

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /suppliers | Yes | List suppliers |
| POST | /suppliers | Yes | Create supplier |
| GET | /suppliers/:id | Yes | Get supplier |
| PATCH | /suppliers/:id | Yes | Update supplier |
| DELETE | /suppliers/:id | Yes | Delete supplier |

---

## Error Responses

| Status | Format |
|--------|--------|
| 400 | `{ error, message }` |
| 401 | `{ error: 'No autorizado', message }` |
| 403 | `{ error: 'Forbidden', message }` |
| 404 | `{ error: 'Not found', message }` |
| 500 | `{ error: 'Internal server error', message }` |

---

## CORS

Allowed origins: `http://localhost:3000`, `http://localhost:3001`, `https://tuvia.onrender.com`  
Credentials: true
