# Payroll system (audit)

## Scope and cadence

- Payroll is **per project**, not global to the company.
- One row per **`(projectId, weekStart)`** (unique constraint); **`weekStart`** is the **Monday** of the work week; **`weekEnd`** is **Saturday**.
- Status: **`draft`** → **`closed`** (no further edits expected after close in normal operation).

---

## Mexico-oriented weekly logic

- Salaries are stored as **`Worker.weeklySalary`** (decimal).
- **Paid days** use a **7th-day rule** common in Mexican weekly pay practice:
  - **`getPaidDays(daysWorked)`**: if the worker worked **6** days (Mon–Sat present), **paid days = 7**; otherwise paid days = days worked (0–6).
- **Daily rate:** `weeklySalary / 7`.
- **Base amount:** `dailyRate × paidDays`.
- **Line amount:** `baseAmount + bonus − discount − infonavit − imss` (items hold these fields).

Attendance is the **source of truth** for “days worked” in the week (Mon–Sat flags per worker).

---

## Generation

**Flow (conceptual):**

1. Validate project access for the **organization**.
2. Resolve week range (Mon–Sat, timezone-safe date handling).
3. Load attendance for all workers assigned to the project for that week.
4. If payroll already exists for that week, return existing (no duplicate).
5. Create **`Payroll`** (draft), **`PayrollItem`** per worker, and a **`FinancialMovement`** with **`type: payroll`**, amount = payroll total, **`referenceId`** = payroll id.

Optional: **empty payroll** warnings, **force regenerate**, **bulk labor contracts** (see contract docs).

---

## Closing

- Moving payroll to **`closed`** locks the intent of “this week is finalized” for operational use (exact UI/API rules as implemented in services/controllers).
- Adjustments to items (bonus/discount/legal overrides) may exist before close; post-close behavior should be treated as stable for audit unless documented exceptions exist.

---

## Payroll ↔ contracts

- Labor contracts can be generated **from payroll flows** (single worker or bulk) using org **custom HTML templates** or legacy assembly paths.
- **`WorkerContract`** stores append-only history: worker, project, optional template id, PDF URL—complementary to the generic **`Contract`** table used for full text/PDF storage in some flows.

---

## Payroll ↔ financial ledger

- On payroll **creation**, a **`FinancialMovement`** row is created: **`type = payroll`**, **`projectId`**, **`organizationId`**, **`referenceId`** = payroll id, **`amount`** aligned with payroll total.
- Updates to payroll totals (e.g. recalculation) should update the linked movement when implemented in service code.
- **Project cost** and **reports** aggregate ledger rows by type (`payroll` → labor cost).

This makes **ledger** the canonical cost trace for payroll-driven labor cost, not a separate duplicate table.
