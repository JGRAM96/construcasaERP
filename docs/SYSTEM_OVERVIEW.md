# Tuvia CRM — System Overview

## Purpose

**Tuvia** is a **Construction ERP** (not a generic CRM) for Mexican construction companies. It manages:

- **Projects** (obras) with budget, timeline, and client
- **Workers** (personal) and attendance
- **Payroll** (nómina) with Mexican labor rules (7th day, Infonavit, IMSS)
- **Material orders** (pedidos de material) and purchases
- **Subcontracts** (subcontratos) and payments
- **Contracts** (contratos) — labor and obra, with PDF generation
- **Financial summary** — cost aggregation per project

The system is **multi-tenant** via `organizationId`. All data is scoped to an organization.

---

## Core Modules

| Module | Description |
|--------|-------------|
| **Projects** | Obras with budget, dates, client, resident user |
| **Workers** | Personal, positions, weekly salary, documents (RFC, CURP, NSS, INE) |
| **Attendance** | Daily presence (Mon–Sat) per worker per project |
| **Payroll** | Weekly payroll generation from attendance, editable grid, receipts |
| **Material Orders** | Pedidos, status flow (pending → approved → purchased → invoiced) |
| **Subcontracts** | Subcontratos with payments (anticipo, avance, finiquito) |
| **Contracts** | Labor and obra contracts, templates, bulk generation |
| **Financial** | Cost summary: materials + payroll + subcontracts + other |
| **Estimations** | Resident estimations (cobranza) per project |

---

## Architecture

| Layer | Technology |
|-------|------------|
| **Database** | PostgreSQL (Supabase) |
| **ORM** | Prisma |
| **Backend** | Node.js + Express |
| **Frontend** | Next.js 15 (App Router) |
| **Auth** | Supabase Auth (JWT) |
| **Storage** | Supabase Storage (PDFs, invoices) |
| **PDF** | Playwright / Puppeteer |
| **Deploy** | Render (frontend + backend) |

---

## Multi-Tenant Structure

- **Organization** — Top-level tenant (empresa)
- **OrganizationUser** — Membership with role (admin, residente, compras)
- **RolePermission** — RBAC per resource (projects, workers, payroll, etc.)
- All project-scoped data includes `organizationId` or is reachable via `project.organizationId`

---

## Key URLs

- Frontend: `https://tuvia.onrender.com` (or `localhost:3001`)
- Backend API: `https://tuvia-api.onrender.com` (or `localhost:10000`)
- Supabase: Project-specific (auth, DB, storage)
