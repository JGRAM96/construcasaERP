# TUVIA — Payroll System (Technical Documentation)

## Overview

The payroll system is **project-scoped** and **weekly** (Monday–Saturday). It is generated from attendance data and follows Mexican labor law conventions (7th day rule). All monetary values use Prisma `Decimal` for precision.

---

## Data Model

### Payroll

| Field | Type | Description |
|-------|------|-------------|
| id | uuid | PK |
| projectId | uuid | FK → projects |
| weekStart | Date | Monday (YYYY-MM-DD) |
| weekEnd | Date | Saturday |
| totalAmount | Decimal(15,2) | Sum of all PayrollItem.amount |
| status | enum | draft, closed |
| createdAt | DateTime | |

**Unique constraint:** `(projectId, weekStart)` — one payroll per project per week.

### PayrollItem

| Field | Type | Description |
|-------|------|-------------|
| id | uuid | PK |
| payrollId | uuid | FK → payrolls |
| workerId | uuid | FK → workers |
| daysWorked | int | 0–6 (Mon–Sat present) |
| amount | Decimal(15,2) | Final amount after formula |
| bonus | Decimal(15,2) | Default 0 |
| discount | Decimal(15,2) | Default 0 |
| infonavit | Decimal(15,2) | Default 0 |
| imss | Decimal(15,2) | Default 0 |

---

## Formulas

### 1. Paid Days (7th Day Rule)

```typescript
function getPaidDays(daysWorked: number): number {
  return daysWorked === 6 ? 7 : daysWorked;
}
```

**Logic:** If a worker attends all 6 days (Mon–Sat), they are paid for 7 days (Mexican labor convention).

### 2. Base Amount

```typescript
dailyRate = weeklySalary / 7;
baseAmount = dailyRate * paidDays;
```

**Source:** `Worker.weeklySalary` (Decimal). Division by 7 is the standard weekly salary divisor.

### 3. Final Amount per Item

```typescript
finalAmount = baseAmount + bonus - discount - infonavit - imss;
```

**Editable fields (PATCH):** `daysWorked`, `bonus`, `discount`, `infonavit`, `imss`, y opcionalmente `rfc`, `curp`, `nss` en el payload.

**RFC/CURP/NSS:** solo se escriben en `workers` si el body incluye `overrideWorkerData: true` (confirmación explícita). En ese caso se registra fila en `worker_audit_logs` (`changedFields`, `oldValue`, `newValue`, `changedBy`). Sin ese flag, los datos legales del payload se ignoran (no hay mutación silenciosa).

---

## Generation Flow

**Service:** `payroll.service.ts` → `generatePayroll(projectId, organizationId, weekStart)`

1. **Validate:** `verifyProjectAccess(projectId, organizationId)`
2. **Parse week:** `getWeekRange(weekStart)` → `{ start: Date (Mon), end: Date (Sat) }` — uses `T12:00:00` to avoid UTC date shifting
3. **Fetch attendance:** `getAttendanceForProject(projectId, organizationId, weekStart)` from `attendance.service.ts`
4. **Check existing:** If payroll exists for `(projectId, weekStart)`, return existing (no duplicate)
5. **Build items:**
   - For each attendance record: `daysWorked = count(mon, tue, wed, thu, fri, sat where present)`
   - `paidDays = getPaidDays(daysWorked)`
   - `dailyRate = worker.weeklySalary / 7`
   - `amount = dailyRate * paidDays`
6. **Transaction:**
   - Create `Payroll` (status: draft)
   - Create `PayrollItem` for each worker
   - Create `FinancialMovement` (type: payroll, referenceId: payrollId, concept: "Nómina semana {weekStart} - {weekEnd}")

---

## Attendance Source

**Service:** `attendance.service.ts` → `getAttendanceForProject`

- **Workers:** All workers assigned to the project via `WorkerProject`
- **Records:** `Attendance` rows for `workerId` + `date` in week range
- **Output:** Array of `{ workerId, mon, tue, wed, thu, fri, sat }` (booleans)
- Workers with no attendance appear with all days `false` (0 days worked)

---

## Editable Grid (PATCH)

**Endpoint:** `PATCH /payroll/:id/items`
**Body:** `{ items: [{ payrollItemId, daysWorked?, bonus?, discount?, infonavit?, imss?, rfc?, curp?, nss? }], overrideWorkerData?: boolean }`

**Restrictions:**
- Only when `status === 'draft'`
- Recalculates `amount` per item using the formula above
- Updates `Payroll.totalAmount` = sum of all items
- Sincroniza el **único** `FinancialMovement` (tipo `payroll`, `referenceId` = nómina): crea si faltaba o actualiza monto/concepto; valida `totalAmount === ledger amount` en la misma transacción
- `rfc`, `curp`, `nss` are persisted to `Worker` record

---

## Status Flow

| Status | Editable | Description |
|--------|----------|-------------|
| draft | Yes | Initial state; items can be modified |
| closed | No | Final; no edits allowed |

**Close:** `POST /payroll/:id/close` → valida primero que exista **exactamente un** movimiento ledger y que coincida con `totalAmount`; si no, **409** y no cierra. Luego transición **draft → closed** (si ya está cerrada, responde 200 con la misma nómina, idempotente).

---

## Financial Integration (ledger)

**Invariante:** una nómina ⇒ **exactamente un** `FinancialMovement` con `type: 'payroll'` y `referenceId` = id de la nómina; `amount` = `payroll.totalAmount` (validado con `Decimal.equals`).

| Operación | Comportamiento |
|-----------|----------------|
| **Generate** | Crea el movimiento y **assert** en la misma transacción (`payrollLedgerSync.ts`). |
| **PATCH items** | Recalcula total, **`syncPayrollFinancialMovementInTx`** (crea si faltaba; error si hay duplicados), luego assert. |
| **Close** | **Assert** antes de pasar a `closed`; inconsistencia ⇒ **409** (`PayrollLedgerInconsistencyError`). |
| **Replace** | Borra movimientos `payroll` de esa nómina y regenera (generación vuelve a crear + assert). |

Código: `backend/src/modules/construction/payroll/payrollLedgerSync.ts`.

---

## Receipts

| Endpoint | Description |
|----------|-------------|
| `GET /payroll/:id/receipt/:workerId` | Single worker receipt PDF (+ persiste PDF en storage y fila `payroll_receipts`) |
| `GET /payroll/:id/receipts` | All workers in one PDF (+ un PDF por ítem en storage + registros) |
| `POST /payroll/:id/receipts/bulk` | Body: `{ payrollItemIds: string[] }` — PDF combinado + persistencia por ítem |
| `GET /payroll/:id/receipts/history` | JSON: historial de recibos archivados (`pdfPath`, trabajador, fecha) |

**Service:** `payrollReceipt.service.ts` — uses Playwright/Puppeteer with `payroll_receipt.html` template.

---

## Replace Flow

**Endpoint:** `POST /projects/:projectId/payroll/replace`  
**Body:** `{ payrollId: string }`

1. Verify project access
2. Delete `FinancialMovement` where `type='payroll'` and `referenceId=payrollId`
3. Delete `Payroll` (cascade deletes `PayrollItem`)
4. Call `generatePayroll(projectId, organizationId, weekStart)` with same week

---

## API Endpoints Summary

| Method | Path | Description |
|--------|------|-------------|
| POST | /projects/:projectId/payroll/generate | Generate payroll (body: `{ weekStart, autoGenerateContracts?, contractTemplateId? }`) |
| GET | /projects/:projectId/payroll | List payrolls for project |
| POST | /projects/:projectId/payroll/replace | Delete + regenerate (body: `{ payrollId }`) |
| GET | /payroll | List all payrolls (organization) |
| GET | /payroll/:id | Get payroll with items |
| PATCH | /payroll/:id/items | Update items (draft only) |
| POST | /payroll/:id/close | Close payroll (optional body: auto-generate contracts) |

---

## Contratos automáticos tras nómina

Si el cliente envía **`autoGenerateContracts: true`**:

- **Tras generar** (`POST .../payroll/generate` o `POST /payroll/generate/force`): solo si la respuesta incluye **`created: true`** (nómina nueva para esa semana), se llama internamente a la misma lógica que el bulk manual (`worker_contracts`, plantilla por defecto o `contractTemplateId`).
- **Tras cerrar** (`POST /payroll/:id/close`): solo si la nómina **no** estaba ya cerrada (`alreadyClosed: false`), se ejecuta la misma generación.

Requisitos: al menos una plantilla `contract` en la organización (si no, `autoContracts` indica `no_template`). Respeta `contracts.canCreate` cuando `RBAC_ENFORCE=true`.
| GET | /payroll/:id/receipt/:workerId | Single receipt PDF |
| GET | /payroll/:id/receipts | All receipts PDF |
| POST | /payroll/:id/receipts/bulk | Bulk receipts PDF (body: `{ payrollItemIds }`) |

---

## Dependencies

- `attendance.service.ts` — `getAttendanceForProject`
- `prisma` — Payroll, PayrollItem, FinancialMovement, Worker, WorkerProject
- `payrollReceipt.service.ts` — PDF generation
