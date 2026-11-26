# Auditoría — sistema de nómina (flujo completo)

Diagnóstico técnico basado en `payroll.service.ts`, `attendancePayrollSync.service.ts`, `payroll.controller.ts`, `payrollReceipt.service.ts`, `payroll/page.tsx`, `payroll/history/page.tsx`.  
**Sin propuestas de solución.**

---

## 1. Cálculo `weekly_salary / 7`

### Backend (fuente canónica para montos persistidos)

| Ubicación | Implementación |
|-----------|----------------|
| `generatePayroll` | `Decimal(weeklySalary).div(7)` → `dailyRate`; `amount = dailyRate.mul(paidDays)` |
| `attendancePayrollSync.service.ts` | Igual: `weeklySalary.div(7)`, luego `baseAmount.mul` no — `dailyRate.mul(paidDays)` |
| `buildPreparedItemRow` / `updatePayrollItems` | `weeklySalary.div(7)` → `dailyRateSnapshot`; `baseAmount = dailyRateSnapshot.mul(paidDays)` |

La aritmética monetaria usa **`Decimal` de Prisma** hasta persistir en PostgreSQL (`Decimal`/`numeric` en columnas).

### Regla del 7.º día (`paidDays`)

- **`payroll.service.ts`** — `getPaidDays`: `daysWorked >= 6` → **7**; si no, `daysWorked`.
- **`attendancePayrollSync.service.ts`** — `getPaidDays`: **idéntico** (`>= 6` → 7).
- **`payrollReceipt.service.ts`** — función local `getPaidDays`: **`daysWorked === 6` → 7**, si no `daysWorked` (**solo exactamente 6**, no `>= 6`**). Divergencia potencial si algún ítem tuviera `daysWorked > 6` por datos anómalos.

---

## 2. Precisión, redondeo, JSON y PDF

### `serializeMoney` (`core/money/serializeMoney.ts`)

- Convierte `Decimal` → **`Number(...)`** para JSON.
- **Pérdida de precisión decimal** respecto a `Decimal` completo; el cliente recibe float IEEE 754.

### PDF de recibo (`payrollReceipt.service.ts` — `buildReceiptVars`)

- Recalcula **`dailyRate = weeklySalary.div(7)`** usando **`worker.weeklySalary` actual** del join, no necesariamente solo snapshots del ítem para la línea “Salario”.
- Montos mostrados en tablas usan **`formatCurrency`**, que hace **`Number(amount)`** sobre `Decimal`.
- **`total_neto_formatted`** usa **`item.amount`** (valor persistido en `payroll_items`).
- Las **percepciones/deducciones** en HTML se arman con **`baseAmount` recalculado** + bonus/discounts desde ítem; **no hay aserción** en código revisado de que `totalPercepciones - totalDeducciones === item.amount` tras redondeo/recálculo.

**Riesgo de discrepancia UI/PDF vs BD:** si **`workers.weeklySalary`** cambia después de generar la nómina, el PDF puede mostrar un **desglose distinto** al **`amount`** almacenado (que se calculó con snapshot o salario anterior).

### Frontend (`payroll/page.tsx`)

- **`computeFinalAmount`** / **`computeBaseAmount`** usan **`number`** (IEEE).
- **`Subtotal`** por obra y **«Total en tiempo real»** suman **`computeFinalAmount(...)`** por ítem **no** suman `item.amount` del backend.
- **`getDailyRateAndPaidDays`**: si falta `dailyRate`, **infiere** tasa a partir de `amount`, bonus, descuentos (`base / paidDays`) → deriva en **float**.

**Consecuencia:** totales mostrados en pantalla pueden **no coincidir** con `payroll.totalAmount` ni con la suma exacta en BD.

---

## 3. Flujo end-to-end (resumen)

```mermaid
flowchart TD
  subgraph gen["Generación POST generate"]
    G1[getAttendanceForProject] --> G2[Por cada worker asignado a obra]
    G2 --> G3[getPaidDays + dailyRate = weekly/7]
    G3 --> G4[Crear Payroll + PayrollItems + FinancialMovement]
  end

  subgraph sync["Tras PUT asistencia"]
    S1[saveAttendance] --> S2[syncPayrollItemsFromAttendanceData]
    S2 --> S3{¿Payroll draft misma semana?}
    S3 -->|No| S4[ok false sin error HTTP obligatorio]
    S3 -->|Sí| S5[Por cada record asistencia]
    S5 --> S6{¿Existe payroll_item?}
    S6 -->|No| S7[continue silencioso]
    S6 -->|Sí| S8[Update ítem + total payroll + ledger]
  end

  subgraph replace["POST payroll/replace"]
    R1[Eliminar movimientos payroll + delete Payroll] --> R2[generatePayroll force true]
    R2 --> R3[Nuevo Payroll id + nuevos ítems]
  end
```

---

## 4. Creación de `payroll_items`

| Momento | ¿Crea ítems? |
|---------|----------------|
| **`generatePayroll`** | **Sí**, uno por cada **registro** devuelto por `getAttendanceForProject` (un renglón por trabajador **asignado** al proyecto). |
| **`syncPayrollItemsFromAttendanceData`** | **No** crea ítems; solo **`update`** si ya existe fila `payrollId + workerId`. |
| **`updatePayrollItems`** | **Sí** puede **`create`** si el payload trae `workerId` sin ítem existente (`createByWorkerId`), con validación `WorkerProject`. |

---

## 5. Por qué un trabajador «no aparece»

Causas ** coherentes con el código**:

1. **No está en `WorkerProject`** para esa obra → no entra en `getAttendanceForProject` → **no** se crea línea en **`generatePayroll`**.
2. **Generación previa** sin ese trabajador; luego se **asignó** a la obra → **sync de asistencia no crea** `payroll_item` → sigue sin línea hasta **regenerar** (`replace`) o **PATCH items** con alta explícita por `workerId`.
3. **`weeklySalary` nulo** en generación → `DATA_GUARD` / error y ese trabajador puede abortar todo el `generatePayroll` según el flujo de error (bloqueante).
4. Filtros **organizationId** en `verifyProjectAccess` / workers — trabajador de **otra org** no cuenta.

---

## 6. Botón «regenerar nómina» (`POST /projects/:projectId/payroll/replace`)

**Backend** (`replacePayroll` + `replacePayrollHandler`):

1. Comprueba acceso al proyecto y localiza la nómina (`draft` únicamente; **cerrada** → error).
2. En transacción: **`financialMovement.deleteMany`** (tipo payroll, `referenceId`), luego **`payroll.delete`** (cascade sobre ítems según schema).
3. Fuera de esa transacción devuelve **`generatePayroll(projectId, organizationId, weekStartStr, { force: true })`**.

**Qué hace en la práctica:**

- **Borra** la nómina y sus ítems (y movimiento ledger asociado).
- **Vuelve a generar desde cero** con la misma semana, misma lógica que «Generar nómina», con **`force: true`** (permite regenerar aunque hubiera estado vacío/$0 según reglas de `EMPTY_PAYROLL_WARNING`).
- **Sí recalcula** montos desde asistencia/salarios actuales.
- **Sí crea ítems nuevos** (nuevo `Payroll` con **nuevo `id`**).

**Frontend** (`payroll/history/page.tsx`): `handleReplace` → POST body `{ payrollId }` → navega al nuevo id devuelto.

---

## 7. Inconsistencias frontend / backend y lógica duplicada

| Tema | Detalle |
|------|---------|
| Totales en pantalla | Se calculan con **`number`** y fórmulas locales; el backend persiste **`Decimal`** y **`payroll.totalAmount`**. |
| `getPaidDays` | Frontend usa `daysWorked >= 6 ? 7` (alineado con backend principal); PDF usa **`=== 6`** en una función local. |
| Fórmula duplicada | `weekly/7`, bonus, descuentos repetidos en **`generatePayroll`**, **`sync`**, **`buildPreparedItemRow`**, **`buildReceiptVars`**. |
| Asistencia → API | `saveAttendance` puede **no** reflejar fallo de sync en HTTP si **`ok: false`** (documentado en auditorías previas). |

---

## 8. Causas raíz plausible para **2499.98**

1. **Suma de líneas en BD** con `numeric`/Decimal por ítem; **pequeñas diferencias** al sumar vs **un** `totalAmount` si en algún paso se redondeó distinto (menos probable si todo es Decimal encadenado).
2. **`serializeMoney` → Number** en API: el cliente muestra/recalcula con **float** → totales **2499.98** vs **2500.00** esperados al sumar mentalmente.
3. **UI «Total en tiempo real»** no usa **`py.totalAmount`** sino **suma recalculada** (`computeFinalAmount`) → **desalineación sistemática** frente al total persistido.
4. **Inferencia de `dailyRate`** en `getDailyRateAndPaidDays` cuando falta en payload → divisiones **float** (`base / paidDays`).

---

## 9. Causas raíz plausible para **empleados faltantes**

1. No asignados al proyecto en **`worker_projects`** al generar.
2. Ítem **nunca creado**; **sync** no añade filas nuevas.
3. Error **`weeklySalary` null** interrumpe generación (según manejo de error en la petición).

---

## 10. Race conditions

- **`ensureOrganizationPlan`** carga conteos una vez por request; **`generatePayroll`** / **`replacePayroll`** releen datos en sus propias transacciones. Dos **generaciones concurrentes** para la misma semana pueden competir por **`@@unique(projectId, weekStart)`** (segunda falla o comportamiento de error según manejo).
- **Sync** + **guardado manual** concurrente: último commit gana; sin semántica de bloqueo explícita revisada.

---

## 11. Queries sin scope (nómina)

Dentro de los servicios auditados, los accesos por **`payrollId`** / **`projectId` + `organizationId`** usan **`findFirst`/`updateMany` con `project: { organizationId }`** donde aplica. **`Payroll`** no está en el middleware de org por modelo; la responsabilidad está en las **cláusulas explícitas** del servicio.

---

## Archivos revisados

- `backend/src/modules/construction/payroll/payroll.service.ts`
- `backend/src/modules/construction/payroll/attendancePayrollSync.service.ts`
- `backend/src/modules/construction/payroll/payroll.controller.ts`
- `backend/src/modules/construction/payroll/payrollLedgerSync.ts`
- `backend/src/modules/payroll/services/payrollReceipt.service.ts`
- `backend/src/core/money/serializeMoney.ts`
- `frontend/src/app/(app)/payroll/page.tsx`
- `frontend/src/app/(app)/payroll/history/page.tsx`

---

*Solo diagnóstico; sin remedios implementados.*
