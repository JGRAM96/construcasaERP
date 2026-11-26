# Tuvia — Database Schema (Audit, Simplified)

Prisma schema: `backend/prisma/schema.prisma`. This is a **conceptual** summary for auditors.

---

## Core tenancy

### Organization
- **id** (UUID), **name**, **ownerId** (User), **planType**, **createdAt**
- **Relations**: `projects`, `workers`, `contracts`, `suppliers`, `users` (memberships), `invitations`, `contractTemplatesCustom`

### OrganizationUser
- **organizationId** + **userId** (unique), **role** (`admin`, `residente`, `compras`, `member`, `owner`, …)

---

## Project & money

### Project
- **organizationId**, **name**, **clientName**, **location**, **budgetAmount**, dates, **status**, **residentUserId** (optional)
- **Relations**: `payrolls`, `workers` (via `WorkerProject`), `materialOrders`, `financialMovements`, `estimations`, `subcontracts`, `contracts`

### FinancialMovement
- **projectId**, **organizationId**, **type** (`payroll` | `material` | `expense` | `adjustment` | `income`)
- **subtype** (optional), **referenceId** (links to payroll id, order id, etc.), **concept**, **amount**, **createdAt**
- **FK**: primarily to **Project** (cascade on project delete). Used for dashboards and cost aggregation.

---

## Workforce

### Worker
- **organizationId**, **name**, **position**, **weeklySalary**, **rfc/curp/nss**, optional **photoUrl** / legacy URL fields
- **Relations**: `assignments` (`WorkerProject`), `attendances`, `payrollItems`, `documents`, `contracts`

### WorkerDocument
- **workerId**, **documentType** (enum: nss, rfc, curp, ine, contract), **textValue**, **fileUrl**, **createdAt**
- Unique **(workerId, documentType)**

### WorkerProject
- **workerId**, **projectId**, **assignedAt** — many-to-many assignment

### Attendance
- **workerId**, **date**, **present** — unique per worker+day

---

## Payroll

### Payroll
- **projectId**, **weekStart**, **weekEnd**, **totalAmount**, **status** (`draft` | `closed`)
- Unique **(projectId, weekStart)**

### PayrollItem
- **payrollId**, **workerId**, **daysWorked**, **amount**, **bonus**, **discount**, **infonavit**, **imss**
- Business rules compute **paid days** and rates server-side for display consistency.

---

## Contracts

### Contract
- **contractId** (human-readable unique, e.g. `CO-2026-0001`), **contractType**, **formData** (JSON), **contractText** (long text/HTML), **pdfPath** (public URL)
- **userId**, **organizationId**, **workerId**, **projectId** (all optional where applicable)
- Links to org/worker/project for CRM and labor PDFs.

---

## Materials

### MaterialOrder / MaterialOrderItem / MaterialPurchase
- Order per **project**, status enum (`pending` → `approved` → `purchased` → `invoiced`), line items, optional **MaterialPurchase** with **totalAmount** and **invoiceUrl**.

---

## Subcontracts

### Subcontract / SubcontractPayment
- **projectId**, amounts, **status**, payments with **type** (anticipo, avance, finiquito) and **date**.

---

## Estimations

### Estimation
- **projectId**, **amount**, **estimationDate**, **pdfUrl**, **isPaid**, **createdAt**

---

## Other (not exhaustive)

- **Supplier**: org-scoped directory.
- **ContractTemplateCustom**: org HTML templates for labor bulk.
- **MaterialCatalog**: global catalog for search.
- **User**, **UserPlan**: SaaS plan limits for contracts.

---

## Relationships (mental model)

```
Organization ─┬─< Project ─┬─< Payroll ─< PayrollItem >─ Worker
              │           ├─< FinancialMovement
              │           ├─< MaterialOrder
              │           ├─< Estimation
              │           └─< Subcontract
              ├─< Worker ─┬─< WorkerDocument
              │           └─< WorkerProject >─ Project
              └─< Contract (org / worker / project links)
```

---

## Important fields for audit

| Area | Field | Why |
|------|--------|-----|
| Ledger | `FinancialMovement.referenceId` | Joins payroll/order to movement |
| Payroll | `Payroll.status` | Edits vs closed |
| Contracts | `pdfPath` | Must be valid public URL after upload |
| Workers | `WorkerDocument.fileUrl` | Points to Supabase object |
