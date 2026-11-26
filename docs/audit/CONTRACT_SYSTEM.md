# Contract system (audit)

## Template families

1. **Built-in clause assembly (obra / labor catalogs)**  
   - Templates reference **clause codes**; clauses live in DB (`Clause` / labor variants).  
   - Assembly orders sections, replaces `{{variables}}`, produces full contract text for PDF.

2. **Organization custom templates (`ContractTemplateCustom`)**  
   - **Canonical source:** **HTML** stored in DB.  
   - **Variables:** JSON list of placeholder names (e.g. `{{nombre}}`); API requires this list for validation/traceability.  
   - **Types:** `contract` (labor PDFs) vs `receipt` (other docs—pipeline may differ).  
   - **Version** increments on content updates; optional **version snapshots** for history.

3. **Upload path**  
   - DOCX → HTML conversion (e.g. mammoth) for initial HTML, then edit/variable declaration in UI.

---

## Template editor (product)

- Rich editing of **HTML** (and variable list) in the product; advanced users may edit raw HTML where enabled.
- Preview and PDF generation use the stored HTML after variable substitution.

---

## Variable builder

Variables typically cover:

- **Worker:** name, IDs, salary-related fields as modeled in services.  
- **Project:** name, client, location, etc.  
- **Salary / payroll:** weekly salary, derived amounts when applicable.  
- **Dates:** hire dates, week ranges, custom fields from forms.

Exact naming comes from template HTML and server-side **variable resolution** services (single source: template + worker/project/payroll context).

---

## Contract generation modes

| Mode | Description |
|------|-------------|
| **Single** | One contract for one worker/context; may use clause assembly or custom HTML path. |
| **Bulk (payroll)** | Generate many labor PDFs for a project/week from selected template; skips workers already covered when configured. |
| **Auto-generation** | Optional automatic contract creation when payroll is new and flags/templates are set (bulk contract hooks). |

PDF pipeline uses **headless browser** (Playwright / similar) HTML → PDF for consistency with preview.

---

## Persistence

- **`Contract`** stores structured record: type, JSON **`formData`**, **`pdfPath`**, optional **`workerId` / `projectId` / `organizationId`**, contract text, etc.  
- **`WorkerContract`** (history): links **worker + project + optional template + pdf URL** for audit trail and listings (“contracts generated for this worker on this job”).

---

## Audit notes

- **Not** e-signature custody: PDFs are documents of record; legal validity is a customer/process matter outside the software’s scope.  
- Template **content** is customer/org responsibility; the system enforces structure, variables, and generation mechanics.
