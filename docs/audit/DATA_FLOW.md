# Tuvia — Data Flows (Audit)

Step-by-step **behavior** as implemented (not every edge case).

---

## 1. Payroll flow

1. **Workers** are created at organization level and **assigned** to a **project**.
2. **Attendance** (optional path): daily presence can be recorded per worker/project; it does **not** automatically block payroll generation—it is a parallel operational record.
3. **Payroll generation** (`POST …/payroll/generate`): creates a **Payroll** for a project/week and **PayrollItem** rows per assigned worker (days worked, amounts from salary rules).
4. **Financial movement (payroll)** is created **when payroll is generated**: one `FinancialMovement` of type `payroll`, `referenceId` = payroll id, amount = payroll total.
5. **Edits** to items while draft (`PATCH …/payroll/:id/items`): recalculates line amounts and payroll total; **updates** the existing payroll `FinancialMovement` amount if found.
6. **Replace payroll** (`POST …/payroll/replace`): deletes payroll-linked payroll-type movements and the payroll, then regenerates for that week.
7. **Close payroll** (`POST …/payroll/:id/close`): sets status to `closed` (does not create a new movement; ledger was already tied at generation).

**Takeaway**: Ledger payroll cost appears at **generation**, not only at close.

---

## 2. Contract generation (labor, from payroll)

1. User selects workers on **payroll UI** and opens **contract generation modal**.
2. **POST `/contracts/bulk`**: body includes `payrollId`, workers (and optional template id / overrides).
3. Backend loads payroll + workers, assembles HTML/text per worker, merges into **one PDF buffer**.
4. **PDF uploaded** to Supabase Storage (`contracts` bucket, path under `organizationId/…`).
5. **Public URL** obtained; **one Contract row per worker** stored with same `pdfPath` (merged file); headers `X-Pdf-Url` / `X-Pdf-Path` returned for clients.
6. Frontend can download / open URL; preview also uses returned **blob**.

**Non-payroll contracts** (`POST /contracts/generate`): single PDF, upload + DB row; user plan guards apply.

---

## 3. Materials / orders flow

1. **Create order** (`POST /projects/:projectId/orders`): order in `pending` (RBAC: orders create).
2. **Approve** (`PATCH /orders/:id/status`): moves through workflow (e.g. pending → approved) per business rules.
3. **Register purchase / invoice** (`POST /orders/:id/invoice` or flow that creates **MaterialPurchase**): when purchase is first registered with amount, a **FinancialMovement** of type `material` is **created** (`referenceId` = order id). Updates adjust the same movement if purchase already exists.
4. **Financial impact**: project cost summaries and admin dashboards aggregate these **material** movements.

---

## 4. Estimations flow

1. **List / create** (`GET/POST /projects/:projectId/estimations`): any authenticated org member with access can list/create (amount, date; optional PDF base64 → uploaded to storage, URL on row).
2. **Mark paid** (`POST …/estimations/:estimationId/mark-paid`): requires **`financial` + `canApprove`** (typically **admin**, not residente by default). Creates/updates ledger impact as **income**-related flow in service layer.

**Admin vs residente**: residente usually **creates** estimations and sees project data; **marking paid** is restricted to roles with that permission (often admin only).

---

## 5. Worker documents upload

1. **POST `/workers/:id/documents`** with `documentType` (e.g. `ine`, `rfc`, `curp`, `nss`) and `textValue` and/or **base64 file**.
2. If base64: file stored under `contracts` bucket path `organizationId/workers/{workerId}/…`, public URL saved on **WorkerDocument**.
3. **Upsert** by `(workerId, documentType)` replaces DB fields; **old Storage objects may not be deleted** (known issue area—see `KNOWN_ISSUES.md`).

---

## 6. Subcontracts

- **CRUD + payments** under `/projects/.../subcontracts` and `/subcontracts/...`.
- **FinancialMovement** integration for subcontracts is **not** the same as payroll/materials in the grep-visible layer—cost may appear in summaries via other paths or future work; treat subcontract **payments** as domain-specific unless confirmed in ledger code.

---

## 7. Organization export / delete

- **Export**: JSON bundle of org-scoped entities (projects, workers, payrolls, contracts, movements, etc.).
- **Delete**: admin/owner; DB cascade + Storage prefix deletion under org id.
