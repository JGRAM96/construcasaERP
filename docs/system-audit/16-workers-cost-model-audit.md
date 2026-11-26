# Auditoría — modelo de costos y personal (Worker / WorkerProject / FinancialMovement)

Diagnóstico basado en `schema.prisma`, `workers.service.ts`, `projectCost.service.ts`, `reports.service.ts`, flujos de nómina. **Sin propuestas de solución.**

---

## 1. ¿Todos los workers deben pertenecer a un proyecto?

**En base de datos:** **No.** El modelo `Worker` solo exige **`organizationId`**. La relación con obras es opcional vía tabla **`WorkerProject`** (`assignments`).

**En el flujo principal de alta:** **`createWorker`** crea **siempre** la fila `Worker` **y** un **`WorkerProject`** para el `projectId` de la ruta (`workers.service.ts`). Así, el camino feliz deja al trabajador **asignado al menos a esa obra**.

**Estados posibles sin obra:**

- Trabajador creado por **`createWorker`** y luego **desasignado** de todas las obras (`unassignWorker` sin otras asignaciones) → puede quedar **sin** filas en `WorkerProject`.
- Datos inconsistentes o migraciones → `Worker` sin filas `WorkerProject`.

**Listados:**

- **`listWorkersForOrganization` / `listWorkersForOrganizationWithProjects`** listan por **`organizationId`**; las asignaciones pueden ser **lista vacía**.

**Conclusión:** el producto **permite** trabajadores “huérfanos” de obra a nivel de esquema y de ciertos flujos; la operación típica los **ancla** a una obra al crearlos desde proyecto.

---

## 2. ¿Existe soporte para costos indirectos?

**Ledger (`FinancialMovement`):**

- Tipos de enum: `payroll`, `material`, `expense`, `adjustment`, `income`, `subcontract`.
- **`expense`** y **`adjustment`** se suman en **`otherCosts`** en **`calculateProjectCost`** (`projectCost.service.ts`), junto al costo directo (nómina + materiales + subcontratos).

**Semántica:**

- **`otherCosts`** es un **cubo agregado por proyecto**: cualquier movimiento `expense`/`adjustment` ligado a ese **`projectId`**, **sin** desglose nativo de “indirecto de personal” vs otros gastos generales.
- **No** hay entidad de costo indirecto de RH ni centro de costos fuera de obra en el modelo revisado.
- **Todo movimiento financiero exige `projectId`** (FK compuesta con `organizationId`) — **no** hay filas de ledger solo a nivel organización para gastos centrales.

**Conclusión:** hay **canal genérico** (`expense` / `adjustment` por obra), **no** un modelo explícito de costos indirectos de personal ni de OFICINA/CENTRAL sin proyecto.

---

## 3. Modelo analizado

### `Worker`

- Pertenece a **`Organization`** (`organizationId`).
- Campos operativos: nombre, puesto, **`weeklySalary`** (referencia para nómina), documentos, etc.
- **No** tiene `projectId` directo; la obra se cruza por **`WorkerProject`** y por **`Payroll` → proyecto**.

### `WorkerProject`

- Tabla de unión **`workerId` + `projectId`** con **`@@unique([workerId, projectId])`**.
- Permite **varias obras** por trabajador (N:M).

### `FinancialMovement`

- Siempre ligado a **`projectId`** + **`organizationId`** (FK compuesta a `Project`).
- **`referenceId`** opcional (p. ej. id de nómina para tipo `payroll`).
- **No** incluye **`workerId`**; el costo de mano de obra en ledger es **por proyecto y periodo de nómina**, no por trabajador en esta tabla.

---

## 4. Limitaciones: trabajador sin obra y contabilización del costo

| Pregunta | Respuesta |
|----------|-----------|
| ¿Puede existir un trabajador sin obra? | **Sí** (sin filas `WorkerProject`). |
| ¿Cómo se contabiliza su costo en nómina? | **No entra** en nómina por proyecto mientras **no** esté asignado a esa obra: **`getAttendanceForProject`** y **`generatePayroll`** solo consideran trabajadores con **`assignments.some.projectId`**. |
| ¿Hay ledger de salario sin proyecto? | **No** en el diseño actual: la nómina genera movimiento tipo **`payroll`** asociado al **`projectId`** de esa nómina. |

Un trabajador **solo en plantilla org** (sin obra) **no** genera línea de **`payroll`** ni **`FinancialMovement` payroll** hasta que exista asignación y flujo de nómina por obra.

---

## 5. Impacto en nómina

- **Generación / asistencia:** limitadas a **trabajadores asignados al proyecto**.
- **Plan `maxWorkers`:** el conteo es **`worker.count({ organizationId })`** (`plan.service.ts`) — incluye **todos** los `Worker` de la org, **con o sin** obra → un trabajador sin obra **sigue consumiendo cupo** de plan a nivel organización.
- **Inconsistencia conceptual:** costo de mano de obra en informes por obra **solo** refleja lo que pasó por **payroll por proyecto**; trabajadores huérfanos no aparecen en esas nóminas.

---

## 6. Impacto en reportes financieros

- **`calculateProjectCost` / `getFinancialSummary`:** agregan **`FinancialMovement`** por **`projectId`**. La **mano de obra** (`laborCost`) es la suma de tipo **`payroll`** en ese proyecto.
- **Costos “otros”** (`expense`, `adjustment`) suman **`otherCosts`** por proyecto — posible reflejar gastos administrativos **solo si** se registran contra una obra concreta (no hay campo obligatorio que distinga indirecto admin vs indirecto de campo).

---

## 7. Limitaciones actuales del modelo (lista)

1. **Centro de costo único por movimiento:** ledger siempre anclado a **una obra**; sin gasto org-wide nativo.
2. **Mano de obra en ledger:** agregada por **nómina/proyecto**, **sin** dimensión trabajador en `FinancialMovement`.
3. **Trabajador sin obra:** existe en catálogo y en límite de plan; **no** en costo de obra ni nómina por obra hasta asignar.
4. **Costos indirectos de personal:** no hay tipo ni dimensión específica; solo uso genérico de **`expense`**/**`adjustment`** por proyecto.
5. **Multi-obra:** un mismo trabajador puede estar en varias obras; cada nómina es por **proyecto/semana** — posible solapamiento semanal de costos reales que el modelo no reconcilia a nivel persona.

---

## 8. Riesgos de escalar sin cambios de modelo

| Riesgo | Descripción |
|--------|-------------|
| **Huecos en costo por obra** | Personal “en nómina general” sin modelo equivalente → costo **no** va a `payroll` por proyecto o queda solo en Excel fuera del sistema. |
| **Cupos de plan vs realidad** | `maxWorkers` cuenta cabezas en org; la **carga operativa** por obra no está normalizada en el límite. |
| **Reporting multi-proyecto** | Sin dimensiones extra en ledger, **difícil** auditar costo laboral por persona o por centro indirecto. |
| **Gastos indirectos** | Depende de disciplina de cargar `expense`/`adjustment` por obra; **no** hay separación estándar indirecto/directo en esquema. |

---

## Archivos clave citados

- `backend/prisma/schema.prisma` — `Worker`, `WorkerProject`, `FinancialMovement`, enum `FinancialMovementType`
- `backend/src/modules/construction/workers/workers.service.ts`
- `backend/src/modules/construction/projects/projectCost.service.ts`
- `backend/src/modules/construction/reports/reports.service.ts`
- `backend/src/modules/construction/attendance/attendance.service.ts` — `getAttendanceForProject`
- `backend/src/core/plans/plan.service.ts` — conteo `worker`

---

*Solo diagnóstico; sin remedios implementados.*
