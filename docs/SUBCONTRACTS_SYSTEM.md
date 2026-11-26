# TUVIA — Subcontracts System (Technical Documentation)

## Overview

Subcontracts track external work (subcontratos) per project with payments. Payments update `paid_amount` on the subcontract; total cost is aggregated for financial reports. Subcontract costs are **not** stored in `FinancialMovement`.

---

## Data Model

### Subcontract

| Field | Type | Description |
|-------|------|--------------|
| id | uuid | PK |
| projectId | uuid | FK → projects |
| name | string | e.g. "Instalación eléctrica" |
| totalAmount | Decimal(15,2) | Total contracted |
| paidAmount | Decimal(15,2) | Sum of payments (default 0) |
| status | enum | active, completed, cancelled |
| createdAt | DateTime | |

### SubcontractPayment

| Field | Type | Description |
|-------|------|--------------|
| id | uuid | PK |
| subcontractId | uuid | FK → subcontracts |
| amount | Decimal(15,2) | |
| type | enum | anticipo, avance, finiquito |
| date | Date | |
| receiptPdfPath | string? | URL pública del PDF en Supabase (recibo generado) |
| createdAt | DateTime | |

### Recibo de pago (PDF)

- **Plantilla:** `backend/templates/subcontract_receipt.html` (HTML → `pdfService.generatePdfFromHtml`).
- **Servicio:** `subcontractReceipt.service.ts` → `generateSubcontractReceipt(paymentId, organizationId)`.
- **Variables:** `nombre_subcontrato`, `monto`, `tipo` (etiqueta en español), `fecha`, `obra` (nombre del proyecto).
- **Storage:** bucket por defecto `contracts` (o `SUBCONTRACT_RECEIPTS_BUCKET`), ruta `subcontract-receipts/{organizationId}/{projectId}/{paymentId}.pdf` (`upsert: true` al regenerar).
- **API:** `POST /subcontracts/:id/payments/:paymentId/receipt` — respuesta PDF + cabeceras `X-Pdf-Url`; persiste `receiptPdfPath` en el pago.

---

## Payment Types

| Type | Description |
|------|--------------|
| anticipo | Advance payment |
| avance | Progress payment |
| finiquito | Final settlement |

---

## Business Logic

### Add Payment

**Service:** `subcontracts.service.ts` → `addPayment(subcontractId, organizationId, { amount, type, date })`

1. Verify project access via `subcontract.project.organizationId`
2. Validate `type` ∈ { anticipo, avance, finiquito }
3. `newPaidAmount = subcontract.paidAmount + amount`
4. Transaction:
   - Create `SubcontractPayment`
   - Update `Subcontract.paidAmount = newPaidAmount`

### Delete Payment

**Service:** `deletePayment(paymentId, organizationId)`

1. Find payment with subcontract and project
2. `newPaidAmount = subcontract.paidAmount - payment.amount`
3. Transaction:
   - Delete `SubcontractPayment`
   - Update `Subcontract.paidAmount = newPaidAmount`

### Pendiente (Balance Due)

```
pendiente = totalAmount - paidAmount
```

**Not stored;** computed when needed.

---

## Integration with Cost System

**Financial summary:** `subcontractsCost = SUM(subcontracts.paid_amount)` for project

- **Not** stored in `FinancialMovement`
- Aggregated directly in `reports.service.ts` → `getFinancialSummary`
- Included in `totalCost` and `marginEstimated`

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | /projects/:projectId/subcontracts | List subcontracts for project |
| POST | /projects/:projectId/subcontracts | Create subcontract |
| GET | /subcontracts/:id | Get by ID (with payments) |
| PATCH | /subcontracts/:id | Update (name, totalAmount, status) |
| DELETE | /subcontracts/:id | Delete |
| POST | /subcontracts/:id/payments | Add payment |
| DELETE | /subcontracts/:id/payments/:paymentId | Delete payment |

### Request Bodies

**POST /projects/:projectId/subcontracts**
```json
{ "name": "string", "totalAmount": number }
```

**POST /subcontracts/:id/payments**
```json
{ "amount": number, "type": "anticipo" | "avance" | "finiquito", "date": "YYYY-MM-DD" }
```

---

## Access Control

- All endpoints require `authenticateUser` + `attachOrganizationId`
- Project access verified via `project.organizationId === req.organizationId`
- Subcontract access: `subcontract.project.organizationId`

---

## Dependencies

- `subcontracts.service.ts` — CRUD + payments
- `prisma` — Subcontract, SubcontractPayment, Project
- `reports.service.ts` — `subcontractsCost` aggregation
