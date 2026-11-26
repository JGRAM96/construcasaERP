# Tuvia CRM — Database Schema

## Overview

- **Provider**: PostgreSQL (Supabase)
- **ORM**: Prisma 5.22
- **Schema file**: `backend/prisma/schema.prisma`

---

## Main Tables

### projects

| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| organization_id | uuid | FK → organizations |
| name | string | |
| client_name | string | |
| location | string? | |
| latitude, longitude | float? | |
| budget_amount | decimal(15,2) | Presupuesto |
| start_date, end_date | date? | |
| status | string | default "active" |
| resident_user_id | string? | FK → users |
| contract_extension_amount | decimal? | Ampliación de contrato |
| contract_extension_days | int? | |
| created_at | timestamp | |

**Relations**: material_orders, financial_movements, worker_projects, payrolls, estimations, subcontracts

---

### payrolls

| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| project_id | string | FK → projects |
| week_start | date | Lunes (unique con project_id) |
| week_end | date | Sábado |
| total_amount | decimal(15,2) | |
| status | enum | draft, closed |
| created_at | timestamp | |

**Unique**: (project_id, week_start)

---

### payroll_items

| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| payroll_id | string | FK → payrolls |
| worker_id | string | FK → workers |
| days_worked | int | 0–6 (Mon–Sat) |
| amount | decimal(15,2) | finalAmount |
| bonus | decimal | default 0 |
| discount | decimal | default 0 |
| infonavit | decimal | default 0 |
| imss | decimal | default 0 |

**Formula**: `amount = base + bonus - discount - infonavit - imss`

---

### payroll_receipts

| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| payroll_id | string | FK → payrolls (CASCADE) |
| payroll_item_id | string | FK → payroll_items (CASCADE) |
| worker_id | string | FK → workers (RESTRICT) |
| pdf_path | string | URL pública en Supabase Storage |
| created_at | timestamp | Momento de generación/archivo |

**Índices**: `payroll_id`, `payroll_item_id`. Cada generación de recibo crea un **nuevo** registro (historial; no se sobrescribe).

---

### workers

| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| organization_id | uuid | FK → organizations |
| name | string | |
| position | string | Puesto |
| weekly_salary | decimal(15,2) | Salario semanal |
| rfc, curp, nss | string? | |
| ine_url, tax_certificate_url, photo_url | string? | Supabase Storage |
| active | boolean | default true |
| created_at | timestamp | |

**Relations**: worker_projects, attendances, payroll_items, payroll_receipts, worker_documents, worker_audit_logs

---

### worker_audit_logs

| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| worker_id | string | FK → workers |
| changed_fields | jsonb | Nombres de campos modificados (ej. `["rfc","curp"]`) |
| old_value | jsonb? | Valores anteriores por campo |
| new_value | jsonb? | Valores nuevos por campo |
| changed_by | uuid | Usuario que aplicó el cambio (id de auth) |
| created_at | timestamp | |

**Cuándo:** al guardar ítems de nómina con `overrideWorkerData: true` y cambios en RFC/CURP/NSS.

---

### material_orders

| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| project_id | string | FK → projects |
| created_by_id | string | FK → users |
| status | enum | pending, approved, purchased, invoiced |
| notes | string? | |
| created_at | timestamp | |

**Relations**: material_order_items, material_purchases

---

### financial_movements

| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| project_id | string | FK → projects |
| organization_id | uuid | FK → organizations |
| type | enum | payroll, material, expense, adjustment, income, subcontract |
| subtype | string? | e.g. subcontract_payment, anticipo, estimacion |
| reference_id | string? | e.g. payroll.id, subcontract_payment.id |
| concept | string | |
| amount | decimal(15,2) | |
| created_at | timestamp | |

**Used for**: materialsCost, laborCost, subcontractsCost (type subcontract), income, otherCosts from `financial_movements` groupBy

---

### subcontracts

| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| project_id | string | FK → projects |
| name | string | |
| total_amount | decimal(15,2) | Total contratado |
| paid_amount | decimal(15,2) | default 0 |

**Relations**: subcontract_payments

---

### subcontract_payments

| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| subcontract_id | string | FK → subcontracts |
| receipt_pdf_path | string? | URL del PDF de recibo en Storage |
| amount | decimal(15,2) | |
| type | enum | anticipo, avance, finiquito |
| date | date | |
| created_at | timestamp | |

**Business logic**: `payments` sum → `subcontract.paid_amount`

---

### contract_templates_custom

| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| organization_id | uuid | FK → organizations |
| template_type | enum `CustomTemplateType` | `contract` (contratos/PDF laboral) \| `receipt` (recibos u otros documentos) |
| name | string | |
| html | string | HTML del contrato |
| variables | json | Array de nombres de variables |
| version | int | Incrementa en cada PATCH |
| created_at | timestamp | |

**Variables**: `{{variable}}` en HTML, reemplazadas por valores por trabajador. Los flujos de **contrato** (nómina masiva, regeneración) solo cargan plantillas `type = contract`.

### contract_template_versions

| Column | Type | Notes |
|--------|------|-------|
| id | text | PK |
| template_id | uuid | FK → `contract_templates_custom.id` (ON DELETE CASCADE) |
| html | text | Snapshot del HTML **antes** de cada PATCH |
| created_at | timestamp | |

**Historial**: en cada `PATCH` de plantilla se inserta la versión previa del `html` y luego se aplica el update.

---

## `worker_contracts` (historial de PDFs por trabajador)

Registro append-only de cada contrato generado vinculado a trabajador + obra (+ plantilla opcional). Complementa el modelo `contracts` para listados por perfil.

| Columna | Tipo | Notas |
|---------|------|--------|
| `worker_id` | text | FK → `workers.id` |
| `project_id` | text | FK → `projects.id` |
| `template_id` | uuid, nullable | FK → `contract_templates_custom.id` |
| `pdf_url` | text, nullable | URL del PDF almacenado |
| `created_at` | timestamp | |

---

## Relationships

```
Organization → Project (1:N)
Organization → Worker (1:N)
Project → Payroll (1:N)
Project → MaterialOrder (1:N)
Project → Subcontract (1:N)
Project → FinancialMovement (1:N)
Payroll → PayrollItem (1:N)
Payroll → PayrollReceipt (1:N)
PayrollItem → PayrollReceipt (1:N)
Worker → PayrollReceipt (1:N)
Worker → PayrollItem (1:N)
Worker → WorkerProject (N:M con Project)
Worker → WorkerContract (1:N)
Project → WorkerContract (1:N)
Subcontract → SubcontractPayment (1:N)
ContractTemplateCustom → ContractTemplateVersion (1:N)
```

---

## Key Business Logic Fields

- **payroll_items.amount**: `baseAmount + bonus - discount - infonavit - imss`
- **payroll_items.days_worked**: 0–6 (7th day rule: 6 days = 7 paid)
- **subcontract.paid_amount**: Sum of `subcontract_payments.amount`
- **financial_movements.type**: payroll → laborCost; material → materialsCost; subcontract → subcontractsCost; expense/adjustment → otherCosts; income → ingresos
