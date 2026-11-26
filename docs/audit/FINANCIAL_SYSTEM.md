# Financial system (audit)

## Ledger model

**`FinancialMovement`** is the append-oriented **ledger** for money attributed to a **project** and **organization**:

| Field | Role |
|-------|------|
| `projectId` | Cost/income line belongs to this project. |
| `organizationId` | Tenant key (also enforced by Prisma scope middleware for queries). |
| `type` | **payroll**, **material**, **subcontract**, **expense**, **adjustment**, **income** (see schema enum). |
| `subtype` | Optional discriminator (e.g. subcontract payment subtype). |
| `referenceId` | Link to source entity (payroll id, order id, payment id, etc.). |
| `concept` | Human-readable description. |
| `amount` | Decimal; sign conventions as implemented (costs as positive aggregates in summaries—verify reports for display). |
| `createdAt` | When the movement was recorded. |

The ledger is the **primary input** for operational cost rollups; it is **not** double-entry accounting.

---

## Cost sources (typical)

| Source | When a movement is created |
|--------|----------------------------|
| **Payroll** | Payroll generation / total updates → `type: payroll`, `referenceId` → payroll. |
| **Materials** | Material order reaches **purchased** / purchase registered → `type: material`, `referenceId` → order. |
| **Subcontracts** | Subcontract **payment** recorded → `type: subcontract`, `referenceId` → payment (and `paid_amount` on subcontract for display). |
| **Expenses / adjustments** | Reserved for manual/other lines; UI may be partial—movements may exist if inserted via API/maintenance. |

---

## Real cost vs budget

- **`Project.budgetAmount`** (plus optional extension fields) is the **budget baseline**.  
- **Realized cost** is derived by **summing** ledger movements (and fallbacks where documented, e.g. subcontract paid amount if no movement).  
- Services such as **`calculateProjectCost`** / **`getFinancialSummary`** compute totals: materials + labor + subcontracts + other.

---

## Profit calculation (operational)

Conceptually:

- **Income** from **estimations** (and/or manual income lines where implemented): e.g. paid estimations, advances—see live **`getFinancialSummary`** for exact formulas.  
- **Profit / margin** views compare **income** to **total cost** and **budget** (e.g. margin vs budget, “what’s left” in UI).

**Not** tax profit, not GAAP; for **management visibility** inside the product.

---

## Organization dashboard

- Aggregates **projects** in the org: budgets, costs by category, optional income rollups.  
- Implementation may batch per-project summaries; charts/tables are **read-only analytics** over the same ledger and project tables.

---

## Audit caveats

- **No** SAT / CFDI / official invoicing in product (see `CURRENT_LIMITATIONS.md`).  
- **Raw SQL** and exports bypass Prisma middleware—treat as privileged paths.  
- Time zone and cut-off for “week” and movement **`createdAt`** follow server/logic conventions documented in payroll/orders services.
