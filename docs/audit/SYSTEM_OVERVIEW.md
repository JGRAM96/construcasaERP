# Tuvia — System overview (audit)

## What Tuvia is

**Tuvia** is a **construction-sector SaaS** aimed at small and medium enterprises (SMEs) in **Mexico**. It centralizes operational data for building projects: people, payroll, contracts, purchases, subcontracts, and a simple financial ledger—so teams can run sites without relying on spreadsheets alone.

It is **not** a full ERP or accounting suite (see `CURRENT_LIMITATIONS.md`).

---

## Target users

| Segment | Typical scale |
|--------|----------------|
| Construction companies | **3–10** administrative / back-office staff using the app daily |
| Field / payroll population | Up to roughly **~200 workers** per customer (tracked as workers in the system; actual org size varies) |

Primary personas: **owners/admins**, **site managers (residente)**, **purchasing (compras)**, and **field workers** (data captured via attendance/payroll, not always as named app users).

---

## Core modules

| Module | Purpose |
|--------|---------|
| **Projects** | Construction jobs (`Project`): client, budget, dates, location, resident user link, extensions. |
| **Workers** | Org-level worker master data; assignment to projects (`WorkerProject`); documents; legal fields (RFC, CURP, NSS). |
| **Payroll** | Weekly payroll per **project**, driven by attendance; Mexican weekly salary and 7th-day rule; draft/closed status; optional labor PDF contracts and receipts. |
| **Contracts** | Legal/clause-based construction contracts; **labor** contracts from templates (built-in or org **custom HTML**); PDF generation; history (`WorkerContract`). |
| **Subcontracts** | Subcontractors per project; payments (partial/final); receipts; ties to ledger when payments are recorded. |
| **Financial (ledger)** | `FinancialMovement` per project + organization: costs (payroll, materials, subcontracts, other) and income lines; feeds dashboards and margin views. |

Secondary: **material orders**, **attendance**, **estimations** (billing milestones), **suppliers**, **permissions**, **invitations**.

---

## High-level architecture

| Layer | Technology |
|-------|------------|
| **Frontend** | **Next.js** (React), app router; consumes REST API with auth headers. |
| **Backend** | **Node.js** (Express), **Prisma ORM**, TypeScript. |
| **Database** | **Supabase** — **PostgreSQL** (managed). App uses pooled URL for runtime and direct URL for migrations where required. |
| **Auth** | **Supabase Auth** (JWT); backend validates user and resolves organization membership. |

Deployment patterns (e.g. Render) are documented elsewhere; runtime is stateless HTTP + DB.

---

## Multi-tenant model

- Every tenant is an **`Organization`**.
- Users belong to organizations via **`OrganizationUser`** (role per membership).
- Almost all business data carries **`organizationId`** (UUID) or is reachable only through org-scoped parents (e.g. `projectId` → `Project.organizationId`).
- Requests resolve the active organization via header **`X-Organization-Id`** (or fallback to the user’s first membership), then enforce access and **Prisma-level scoping** (see `RBAC_AND_MULTI_TENANCY.md`).

---

## Document map (audit pack)

| File | Topic |
|------|--------|
| `RBAC_AND_MULTI_TENANCY.md` | Roles, permissions, tenant isolation |
| `PAYROLL_SYSTEM.md` | Weekly payroll, rules, ledger link |
| `CONTRACT_SYSTEM.md` | Templates, generation, history |
| `FINANCIAL_SYSTEM.md` | Ledger, costs, profit, dashboards |
| `USER_AND_ORGANIZATION.md` | Auth, membership, invitations |
| `CURRENT_LIMITATIONS.md` | Explicit non-goals and gaps |
