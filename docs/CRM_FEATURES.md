# TUVIA — CRM Features

**Last updated:** March 2026

## Overview

The Construction CRM module manages projects, workers, material orders, attendance, payroll, and financial tracking. All data is scoped by organization for multi-tenant security.

## Implemented Features

### Projects
- **List** — `GET /projects` — All projects for the organization
- **Create** — `POST /projects` — Name, client, budget, dates
- **Get** — `GET /projects/:id` — Single project
- **Update** — `PATCH /projects/:id` — Partial update
- **Cost Summary** — `GET /projects/:projectId/costs` — Returns `totalCost`, `payrollCost`, `materialCost`

### Workers
- **Architecture** — Workers belong to an organization; assigned to projects via `WorkerProject`
- **List (project)** — `GET /projects/:projectId/workers` — Workers assigned to a project
- **Add (project)** — `POST /projects/:projectId/workers` — Create worker with `name`, `position`, `weeklySalary`
- **List (org)** — `GET /workers` — All workers in the organization
- **Get** — `GET /workers/:id` — Single worker

### Material Orders
- **List** — `GET /projects/:projectId/orders` — Orders for a project
- **Create** — `POST /projects/:projectId/orders` — Material name, unit, quantity
- **Update Status** — `PATCH /orders/:id/status` — `pending` → `approved` → `purchased` → `invoiced`
- **Add Invoice** — `POST /orders/:id/invoice` — Supplier, totalAmount, optional file URL
- **Financial Movement** — When status becomes `purchased` or invoice is added, creates `FinancialMovement` (type: `material`)

### Attendance
- **Get** — `GET /projects/:projectId/attendance?weekStart=YYYY-MM-DD` — Attendance for a project week (Mon–Sat)
- **Upsert** — `PUT /projects/:projectId/attendance` — Bulk upsert daily presence per worker

### Payroll
- **Generate** — `POST /projects/:projectId/payroll` — Body: `{ weekStart: "YYYY-MM-DD" }`
  - Uses Mexican 7th-day rule: 6 days worked = 7 paid
  - Creates Payroll + PayrollItems + FinancialMovement (type: `payroll`)
- **List** — `GET /projects/:projectId/payroll` — Payrolls for a project
- **Get** — `GET /payroll/:id` — Single payroll with items and workers

### Reports
- **Financial Summary** — `GET /reports/:projectId/financial-summary`
  - Aggregates `FinancialMovement` by type (payroll, material, expense, adjustment)
  - Returns budget, materialsCost, laborCost, otherCosts, totalCost, marginEstimated

## Financial Ledger Design

### FinancialMovement
| Field           | Type     | Description                    |
|-----------------|----------|--------------------------------|
| id              | UUID     | Primary key                    |
| projectId       | String   | Project reference               |
| organizationId  | UUID     | Multi-tenant scope              |
| type            | Enum     | `payroll`, `material`, `expense`, `adjustment` |
| referenceId     | String?  | Payroll ID, order ID, etc.      |
| concept         | String   | Human-readable description      |
| amount          | Decimal  | Movement amount                 |
| createdAt       | DateTime | Timestamp                       |

### Automatic Movements
- **Payroll** — Created when payroll is generated; `referenceId` = payroll ID
- **Material** — Created when order status becomes `purchased` or when invoice is added; `referenceId` = order ID or invoice ID

### Cost Summary
`GET /projects/:projectId/costs` sums `FinancialMovement` by type:
- `payrollCost` — Sum of `type = 'payroll'`
- `materialCost` — Sum of `type = 'material'`
- `totalCost` — payrollCost + materialCost (+ expense + adjustment if used)

## Role-Based Permissions (Frontend)

| Permission            | admin | residente | compras |
|-----------------------|-------|-----------|---------|
| Create projects       | ✓     | -         | -       |
| Financial dashboard   | ✓     | -         | -       |
| Manage workers        | ✓     | ✓         | -       |
| Manage payroll        | ✓     | -         | -       |
| Create orders         | ✓     | ✓         | -       |
| Manage attendance     | ✓     | ✓         | -       |
| Approve orders        | ✓     | -         | ✓       |
| Upload invoices       | ✓     | -         | ✓       |
| View projects/orders  | ✓     | ✓         | ✓       |
