# Project Delete Strategy

**Date:** 2025-03-07  
**Project:** Constructor de Contratos de Obra (TUVIA)  
**Purpose:** Define correct behavior when deleting a project. Ensure all dependent data is removed safely.

---

## 1. CURRENT PROJECT DATA STRUCTURE

### Entities Linked to Project

| Entity | Relationship | FK | onDelete |
|--------|--------------|-----|----------|
| **WorkerProject** | Project ↔ Worker assignment | projectId → Project.id | Cascade |
| **MaterialOrder** | Orders for project | projectId → Project.id | Cascade |
| **OrderInvoice** | Invoices on orders | orderId → MaterialOrder.id | Cascade |
| **FinancialMovement** | Financial records (payroll, material) | projectId → Project.id | Cascade |
| **Payroll** | Payroll periods for project | projectId → Project.id | Cascade |
| **PayrollItem** | Line items in payroll | payrollId → Payroll.id | Cascade |
| **Estimation** | Resident estimations | projectId → Project.id | Cascade |
| **Worker** | NOT directly linked | — | — |
| **Attendance** | Via Worker (workerId) | workerId → Worker.id | Cascade (if Worker deleted) |

### Relationship Explanation

- **Worker** belongs to Organization, not Project. Workers are shared across projects via **WorkerProject** (many-to-many).
- **WorkerProject** links a worker to a project. When project is deleted, WorkerProject rows for that project are removed; workers remain.
- **Attendance** is per Worker (workerId, date). It has no projectId. Attendance is organization/worker-scoped; it is filtered by "workers assigned to project" at query time. Deleting a project does not directly affect Attendance records.
- **MaterialOrder** and **OrderInvoice**: Orders belong to project. OrderInvoice cascades from MaterialOrder, so deleting orders removes invoices.
- **FinancialMovement** references projectId; these are created for payroll and material costs.
- **Payroll** and **PayrollItem**: Payrolls are project-scoped. PayrollItem cascades from Payroll.
- **Estimation**: Resident uploads; PDFs stored in Supabase.

### Reports

- **Financial summary** is computed on demand from FinancialMovement, not cached. No separate Report table. When project and its FinancialMovements are deleted, the report simply returns no data.

---

## 2. CASCADE DELETE STRATEGY

### Records Deleted Automatically (via Prisma/DB cascade)

When `Project` is deleted:

| Record | Cascade path |
|--------|--------------|
| WorkerProject | Project.workers → onDelete: Cascade |
| MaterialOrder | Project.materialOrders → onDelete: Cascade |
| OrderInvoice | Via MaterialOrder → onDelete: Cascade |
| FinancialMovement | Project.financialMovements → onDelete: Cascade |
| Payroll | Project.payrolls → onDelete: Cascade |
| PayrollItem | Via Payroll → onDelete: Cascade |
| Estimation | Project.estimations → onDelete: Cascade |

### Records NOT Deleted

| Record | Reason |
|--------|--------|
| **Worker** | Workers belong to Organization. They may be assigned to other projects. Deleting a project only removes their assignment (WorkerProject), not the worker. |
| **Attendance** | Attendance is (workerId, date). Workers remain. Attendance stays. It is not project-scoped in the schema. |
| **Contract** | Contract model has organizationId, not projectId. Contracts are org-level, not project-level. |

### Summary

Project deletion must remove:

- WorkerProject assignments (auto via cascade)
- MaterialOrder and OrderInvoice (auto)
- FinancialMovement (auto)
- Payroll and PayrollItem (auto)
- Estimation (auto)

Workers and Attendance are **not** deleted.

---

## 3. FILE STORAGE CLEANUP

Supabase Storage bucket: `contracts`

### Folders to Clean

| Path pattern | Description |
|--------------|-------------|
| `{organizationId}/estimations/{projectId}/*` | Estimation PDFs. Path format: `{organizationId}/estimations/{projectId}/{timestamp}.pdf` |
| `{organizationId}/{projectId}/*` | Not used currently. Contracts use `{organizationId}/{contractId}.pdf` (no projectId). |

### Paths NOT Project-Scoped (do not delete)

| Path | Description |
|------|-------------|
| `{organizationId}/{contractId}.pdf` | Contract PDFs; contractId is unique, not projectId. Contracts are org-level. |
| `{userId}/{contractId}.pdf` | Fallback when no org. |

### Cleanup Steps

1. List objects in bucket `contracts` with prefix `{organizationId}/estimations/{projectId}/`
2. Delete each object (or use bulk delete if Supabase supports)
3. Optionally remove the folder if empty (some storage systems do this automatically)

### OrderInvoice Files

- `OrderInvoice.invoiceFileUrl` stores a URL (often from storage). If invoices are stored in a project-specific path, those URLs become broken when the folder is deleted. The OrderInvoice record is cascade-deleted with MaterialOrder, so no DB orphan. If invoice PDFs live at `{orgId}/invoices/{orderId}.pdf` or similar, they may need cleanup. Current implementation accepts `invoiceFileUrl` as input; storage path is client-defined. Document the actual storage convention if it exists.

---

## 4. DATABASE STRATEGY

### Option A: Database Cascade

- **Mechanism:** Prisma `onDelete: Cascade` on FK from child to Project.
- **Pros:** Single `delete` on Project; DB handles rest. Atomic, fast, no application logic.
- **Cons:** No hook for storage cleanup. Cascades are implicit; order of deletion is DB-defined.
- **Current state:** Schema already has Cascade on Estimation, MaterialOrder, FinancialMovement, Payroll, WorkerProject.

### Option B: Application Cascade

- **Mechanism:** Application explicitly deletes child records in a transaction before deleting Project.
- **Pros:** Full control; can run storage cleanup between steps; can log; can validate (e.g., block if payroll closed).
- **Cons:** More code; risk of inconsistency if a step fails; must maintain order manually.
- **Cons:** Duplication with DB cascade—if both exist, application deletes may be redundant.

### Recommendation

**Hybrid:**

1. **Use database cascade** for all DB relations (already in place).
2. **Add application logic** only for:
   - Supabase storage cleanup (estimations folder)
   - Permission checks (admin only)
   - Validation rules (e.g., block if closed payrolls exist—see Edge Cases)
   - Transaction wrapper: storage cleanup + `prisma.project.delete()`.

**Why:** Cascade handles DB consistency. Application handles external systems (storage) and business rules. Minimal duplication, clear separation.

---

## 5. SAFE DELETE RULES

### Rule 1: Only Admin Can Delete

- **Permission:** `projects.canDelete`
- **Role:** Admin (or owner) only. Residente and compras must not delete projects.
- **Implementation:** Middleware `requirePermission('projects', 'canDelete')` before delete handler.

### Rule 2: Confirm Deletion in UI

- Show confirmation dialog: "¿Eliminar proyecto {name}? Esta acción no se puede deshacer."
- Require explicit confirmation (e.g., type project name or click "Confirmar eliminación").
- Optionally list impact: "Se eliminarán X pedidos, X nóminas, X estimaciones."

### Rule 3: Soft Delete vs Hard Delete

| Approach | Pros | Cons |
|----------|------|------|
| **Soft delete** | Recoverable; audit trail; reports can exclude "deleted" | Schema change (deletedAt); all queries must filter; storage not reclaimed |
| **Hard delete** | Clean; no schema change; storage freed | Irreversible; no undo |

**Recommendation:** **Hard delete** for this project.

- Simpler schema.
- Construction projects are typically not recovered once removed.
- Clear semantics: "delete" means remove.
- If audit is needed later, add soft delete in a future iteration.

---

## 6. ENDPOINT DESIGN

### Endpoint

```
DELETE /projects/:id
```

### Steps (in order)

1. **Authenticate:** `authenticateUser`
2. **Organization:** `attachOrganizationId`
3. **Permission:** `requirePermission('projects', 'canDelete')` (admin only)
4. **Verify project exists** and belongs to organization
5. **Validate:** (optional) Block if closed payrolls exist; see Edge Cases
6. **Storage cleanup:** Delete `{organizationId}/estimations/{projectId}/` from Supabase bucket `contracts`
7. **Database delete:** `prisma.project.delete({ where: { id, organizationId } })` — cascade removes related records
8. **Response:** 204 No Content or 200 { success: true }

### Transaction Scope

- Use transaction only if storage cleanup is considered critical and must roll back DB on storage failure. Alternative: delete DB first (cascade), then cleanup storage. If storage cleanup fails, log and alert; DB is already consistent.

---

## 7. EDGE CASES

### Payroll Already Closed

- **Issue:** Closed payrolls represent finalized financial records. Deleting them may violate accounting/audit requirements.
- **Options:**
  - **A:** Block project deletion if any payroll has `status: 'closed'`. Return 400: "No se puede eliminar un proyecto con nóminas cerradas."
  - **B:** Allow deletion regardless. Rely on external backups/audit if required.
- **Recommendation:** Option A. Add validation before delete; reject if `prisma.payroll.findFirst({ where: { projectId, status: 'closed' } })`.

### Existing Financial Reports

- Reports are computed, not cached. After deletion, reports for that project return empty. No special handling.

### Active Workers Assigned to Multiple Projects

- **Scenario:** Worker is assigned to Project A and Project B. User deletes Project A.
- **Behavior:** WorkerProject row (worker, projectA) is deleted. Worker remains. Worker's assignment to Project B is unchanged. Worker's Attendance records (worker-level) remain.
- **No edge case:** Cascade handles this correctly.

### Estimations with External PDF URLs

- Estimation.pdfUrl may point to Supabase storage. If we delete the storage folder, URLs break. Since Estimation records are cascade-deleted, no DB orphans. External links (e.g., emailed) would 404. Acceptable for project deletion.

### Orphaned Worker with No Projects

- After deletion, a worker might have no WorkerProject assignments (if they were only on this project). Worker remains. They can be assigned to future projects. No automatic worker deletion.

### Order Invoices Stored Elsewhere

- If OrderInvoice.invoiceFileUrl points to files in a project-specific storage path, those files may become orphaned when OrderInvoice is cascade-deleted. Document the storage layout; if project-scoped, include in cleanup. Current code suggests client provides URL; path may vary.

---

## Document History

| Date | Change |
|------|--------|
| 2025-03-07 | Initial strategy document |
