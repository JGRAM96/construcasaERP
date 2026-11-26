# TUVIA — Financial System (Technical Documentation)

## Overview

The financial system aggregates **costs per project** from the ledger for comparison with budget and **utilidad** (ingresos por estimaciones − costo total). Cashflow/forecasting may be limited. All amounts use `Decimal(15,2)`.

---

## Data Model

### FinancialMovement

| Field | Type | Description |
|-------|------|-------------|
| id | uuid | PK |
| projectId | uuid | FK → projects |
| organizationId | uuid | FK → organizations |
| type | enum | payroll, material, expense, adjustment |
| referenceId | string? | FK to source (payrollId, orderId) |
| concept | string | Human-readable description |
| amount | Decimal(15,2) | |
| createdAt | DateTime | |

**Types:**
- `payroll` — Created when payroll is generated; `referenceId` = payrollId
- `material` — Created when material order status → purchased; `referenceId` = orderId
- `expense` — Manual entry (not implemented in UI)
- `adjustment` — Manual adjustment (not implemented in UI)

### Project

| Field | Description |
|-------|-------------|
| budgetAmount | Decimal(15,2) — project budget |

---

## Cost Calculation

**Fuente de verdad (costo real por obra):** `projects/projectCost.service.ts` → **`calculateProjectCost(projectId, organizationId)`** — cálculo **dinámico** (no tabla materializada). Expone `directCost` (nómina + materiales + subcontratos), `otherCosts`, `totalCost`, `profit` (estimaciones − `totalCost`), `marginVsBudget`.

**Consumidores:** `getProjectCostSummary` (GET `/projects/:projectId/costs`), `getFinancialSummary` (GET `/reports/projects/:id/financial-summary`), dashboard organizacional (agregación batch).

**Service (legacy nombre):** `reports.service.ts` → `getFinancialSummary(projectId, organizationId)` delega en `calculateProjectCost`.

### Formula

```
materialsCost = SUM(financial_movements.amount) WHERE type = 'material'
laborCost       = SUM(financial_movements.amount) WHERE type = 'payroll'
subcontractsCost = SUM(financial_movements.amount) WHERE type = 'subcontract'  (fallback: SUM(subcontracts.paid_amount) si no hay movimientos)
otherCosts     = SUM(financial_movements.amount) WHERE type IN ('expense', 'adjustment')

totalCost       = materialsCost + laborCost + subcontractsCost + otherCosts
marginEstimated = budget - totalCost
```

### Data Sources

| Cost Type | Source | Query |
|-----------|--------|-------|
| materialsCost | FinancialMovement | `type = 'material'`, `projectId`, `organizationId` |
| laborCost | FinancialMovement | `type = 'payroll'` |
| subcontractsCost | FinancialMovement (preferido) | `type = 'subcontract'`; si no hay filas, `_sum.paidAmount` en subcontratos del proyecto (compatibilidad) |
| otherCosts | FinancialMovement | `type IN ('expense', 'adjustment')` |

**Note:** Cada pago de subcontrato crea un `financial_movements` con `type: 'subcontract'`, `subtype: 'subcontract_payment'`, `referenceId: subcontract_payment.id`. Obras sin movimientos legacy usan `subcontracts.paid_amount` en resúmenes.

---

## FinancialMovement Creation

### 1. Payroll

**When:** `payroll.service.ts` → `generatePayroll`  
**On create:** `FinancialMovement` with `type: 'payroll'`, `referenceId: payrollId`, `concept: "Nómina semana {weekStart} - {weekEnd}"`, `amount: payroll.totalAmount`  
**On PATCH items:** Updates existing movement `amount` to new `totalAmount`  
**On replace:** Deletes movement before deleting payroll

### 2. Material

**When:** `orders.service.ts` → `registerPurchase`  
**Condition:** Order must be `status = 'approved'`  
**On create purchase:** `MaterialPurchase` + `MaterialOrder.status = 'purchased'` + `FinancialMovement` with `type: 'material'`, `referenceId: orderId`, `concept: 'Compra materiales pedido'`, `amount: totalAmount`  
**On update purchase:** Updates existing `FinancialMovement.amount` if movement exists

### 3. Subcontract payment

**When:** `subcontracts.service.ts` → `addPayment`  
**On create payment:** `SubcontractPayment` + actualización de `paid_amount` + `FinancialMovement` con `type: 'subcontract'`, `subtype: 'subcontract_payment'`, `referenceId: payment.id`  
**On delete payment / delete subcontract:** Se eliminan los `FinancialMovement` vinculados (`referenceId` = id del pago)

### 4. Expense / Adjustment

**Manual:** No UI or API implemented. Would require direct insert into `financial_movements` with `type: 'expense'` or `'adjustment'`.

---

## API

| Method | Path | Description |
|--------|------|-------------|
| GET | /reports/projects/:id/financial-summary | Financial summary for project |

**Response:**
```json
{
  "budget": number,
  "materialsCost": number,
  "laborCost": number,
  "subcontractsCost": number,
  "otherCosts": number,
  "totalCost": number,
  "marginEstimated": number
}
```

---

## Project Costs Endpoint

**GET:** `/projects/:projectId/costs`  
**Returns:** Same structure as financial-summary (aggregated from projects.controller)

---

## Current Limitations

1. **No profit calculation** — Revenue (estimations) is not compared to cost. `Estimation` model exists but is not linked to financial summary.
2. **No cashflow** — No inflow/outflow timeline or period-based view.
3. **No forecasting** — No projections or budget vs actual over time.
4. **Expense/adjustment** — Types exist in schema but no UI or dedicated API for manual entries.
5. **Subcontracts not in FinancialMovement** — Subcontract costs are aggregated from `subcontracts.paid_amount`; no `FinancialMovement` rows for subcontract payments.
6. **Material order states** — FinancialMovement created only when `registerPurchase` is called (status → purchased). Pending/approved orders do not create movements.

---

## Budget Source

`Project.budgetAmount` — set on create/update. Used as `budget` in financial summary.

---

## Dependencies

- `reports.service.ts` — `getFinancialSummary`
- `prisma` — FinancialMovement, Project, Subcontract
- `Decimal` from `@prisma/client/runtime/library`
