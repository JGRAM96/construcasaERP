# Tuvia — Known Issues & Risks (Audit)

This list mixes **confirmed technical behaviors**, **product gaps**, and **audit hypotheses**. External reviewers should **verify in staging** before legal or compliance conclusions.

---

## Invoices / purchase visibility

- **Material orders**: **invoice** data lives on **MaterialPurchase** (`invoiceUrl`, amounts). UI may not surface invoices consistently across all screens (e.g. list vs detail), or **invoiced** state may be underused.
- **Risk**: Users perceive “invoices not visible” although URLs may exist in DB.

---

## Contracts / PDF 404

- Labor and obra contracts rely on **Supabase Storage public URLs** (`pdfPath`). **404** or broken links occur if:
  - Bucket **not public** or policy blocks read
  - Object deleted but **DB row** remains
  - **CORS / exposed headers**: frontend must read `X-Pdf-Url` (backend exposes these headers in CORS)
- Mitigations implemented in code include upload + DB write + headers; **environment** still must match.

---

## Role / permission inconsistencies

- **Three layers**: JWT user, **OrganizationUser.role**, **RolePermission** rows. Frontend may show/hide UI by **hooks** that don’t mirror every backend `requirePermission` check.
- **residente** vs **admin**: same route sometimes allows **create** but not **approve** (e.g. subcontracts payments, estimations **mark paid**).
- **Risk**: User sees a button that API rejects (403), or opposite—feature missing in UI though allowed.

---

## Subcontracts UI

- Backend exposes full **subcontract** and **payment** APIs with RBAC.
- **Risk**: Some **buttons or shortcuts** may be missing or hidden on certain roles/pages (e.g. payment approval only on detail view), reported as “subcontracts button missing.”

---

## Worker documents — replacement vs Storage

- **POST `/workers/:id/documents`** **upserts** DB and uploads **new** file to Storage.
- **Old file** at previous `fileUrl` may **not be deleted** from Storage → orphan objects and cost leakage.
- **Risk**: “Replacement” in UI still leaves old blobs unless a delete step is added.

---

## Admin vs residente data mismatch

- **Resident** dashboard uses **resident-summary** and project-scoped aggregations.
- **Admin** dashboard may use **financial-summary** / org-wide **payroll** list.
- **Risk**: Same metric (e.g. labor cost) **defined differently** or filtered differently → numbers don’t match user expectations.

---

## UI inconsistencies

- **Patterns**: mix of **edit modes** (e.g. payroll explicit “edit” vs always-on fields historically), **mobile** layout variance, duplicate actions (header vs sticky bar).
- **Decimal/display**: server stores `Decimal`; client must not double-apply business rules (payroll amounts trust backend).

---

## Infrastructure / ops (from general docs)

- **CORS** allowed origins are **hardcoded**—new frontends need backend updates.
- **Migrations**: `DIRECT_DATABASE_URL` required; manual Supabase SQL can **drift** from Prisma.
- **PWA / Service Worker**: may cache stale assets after deploy.

---

## RBAC enforcement

- **`RBAC_ENFORCE`** env can disable checks in some middleware paths—**audit deployments** to ensure production has enforcement **on**.

---

## How to use this document

1. Map each issue to **user story** and **endpoint**.
2. Reproduce on **staging** with a **test org**.
3. Track fixes in issue tracker with links to Prisma/API/UI files.
