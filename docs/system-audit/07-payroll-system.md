# 07 — Sistema de nómina

**Última revisión contra código:** abril 2026

## Registro de discrepancias (auditoría)

| Qué decía la versión anterior | Qué hace el código | Riesgo |
|------------------------------|-------------------|--------|
| “Cadena típica” con RBAC para todo el dominio nómina/asistencia | Rutas **`/projects/:projectId/payroll/*`** montan `requirePermission('payroll', …)` cuando `RBAC_ENFORCE=true`. **`/projects/:projectId/attendance`** no usa `requirePermission` — solo auth + org (+ plan/suscripción en PUT). | Alto (RBAC inconsistente frente al doc genérico) |
| Tras guardar asistencia la nómina queda alineada si existe borrador | `syncPayrollItemsFromAttendanceData` puede devolver `{ ok: false, reason }` (sin nómina borrador, semana inválida, etc.). **`saveAttendance` no comprueba** ese resultado para fallar HTTP; la respuesta puede ser 200 con asistencia guardada aunque la sync no haya aplicado cambios a ítems. | Medio |
| Ítem único por trabajador/nómina | En schema **no** hay `@@unique([payrollId, workerId])` en `PayrollItem`; depende de la lógica de creación. | Bajo |

---

## Flujo (API)

- **Por proyecto:** prefijo `/projects/:projectId/payroll` (`projectPayrollRouter` en `payroll.routes.ts`).
- **Global:** `/payroll` (`payrollRouter`) — listados, detalle por id, recibos, jobs async.

**Cadena en rutas de nómina (proyecto y globales):**  
`authenticateUser` → `attachOrganizationId` → `ensureOrganizationPlan` → `ensureActiveSubscription` → `requirePermission('payroll', …)` *(si RBAC activo por env)*.

**Asistencia (distinto):**  
`projectAttendanceRouter`: `authenticateUser` → `attachOrganizationId`; en **PUT** además `ensureOrganizationPlan`, `ensureActiveSubscription`. **Sin `requirePermission`.**

**Generación de contratos desde nómina:** rutas con `planGuardContracts` y `requirePermission('contracts', ‘canCreate’)` donde corresponde.

## Modelos de datos

- **`Payroll`:** `@@unique([projectId, weekStart])`, `status`, `totalAmount`, fechas semana.
- **`PayrollItem`:** días, montos, snapshots salarial/diario, bonus, descuentos, INFONAVIT, IMSS, notas.
- **`PayrollReceipt`:** `pdfPath`, vínculos a `payroll`, `payrollItem`, `worker`.
- **`PayrollProcessingMetric`:** tiempos de generación PDF.

## Cálculo de línea y días (reglas en código)

- `dailyRate` derivado de salario semanal / 7.
- **Regla 7.º día:** 6 días asistencia (lun–sáb) → 7 días pagados; si no, días pagados = días trabajados (0–6). Implementado en `getPaidDays` (`payroll.service.ts` y `attendancePayrollSync.service.ts`).
- Montos en sync y generación combinan base + bonus − descuentos − cargos según servicio.

## Asistencia → nómina (sincronización)

Tras persistir asistencia (`saveAttendance`):

1. Filas en `attendances` por trabajador/fecha/proyecto/org.
2. Llamada a `syncPayrollItemsFromAttendanceData`.

**Condiciones para actualizar ítems de nómina:**

- Existe `Payroll` en **draft** para el mismo `projectId` y rango de semana coherente con `weekStart`.
- Solo se **actualizan** `payroll_items` que ya existan para ese `payrollId` + `workerId`. Si no hay fila de ítem, el bucle **continúa** sin error para ese trabajador.
- Se recalcula total de `payrolls` y movimiento financiero asociado en la misma transacción de sync.

Si **no** hay nómina borrador: la función devuelve `{ ok: false, reason: ... }` — el guardado de asistencia **igualmente** puede responder éxito (ver discrepancia arriba).

## Datos legales en trabajadores (RFC, CURP, NSS)

- Flujos en `payroll.service` / controladores de ítems; persistencia en `workers` y auditoría cuando el código exija confirmación explícita (`overrideWorkerData`, etc.).

## Generación de recibos (PDF)

- Lógica principal: `backend/src/modules/payroll/services/payrollReceipt.service.ts`.
- HTML → PDF (Playwright); subida a storage cuando aplica.
- **Cola FIFO:** `payrollQueue` (`InMemoryJobQueue`) para trabajo en background; **estado adicional** para PDF combinado async en `Map` en memoria (jobs por `jobId`).
- **`activePayrollJobs`:** deduplicación local por `payrollId` (solo efectiva por proceso).
- Métricas: `PayrollProcessingMetric`.

## Performance y riesgos

- Muchos trabajadores ⇒ muchos PDFs; concurrencia limitada por cola + `PDF_MAX_CONCURRENCY`.
- Colas y Maps **no persisten** ni coordinan entre réplicas — ver **`13-job-queue.md`**.

## Archivos clave

- `payroll.controller.ts`
- `payroll.service.ts`
- `attendancePayrollSync.service.ts`
- `attendance.service.ts`
- `payrollContractWarnings.service.ts`, `payrollContractBulk.service.ts`
