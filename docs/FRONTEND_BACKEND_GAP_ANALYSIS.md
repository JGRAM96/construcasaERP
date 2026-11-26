# Análisis de brechas Frontend-Backend

**Fecha:** 2025-03-17  
**Objetivo:** Detectar funcionalidades implementadas en backend que NO están expuestas o utilizables en frontend.

---

## 1. Funcionalidades completas

| Endpoint | UI | Archivo frontend | Estado |
|----------|-----|------------------|--------|
| `GET /projects/:projectId/costs` | Sí | `dashboard/resident/page.tsx` | ✅ Completo |
| `GET /projects/:projectId/financial-movements` | Sí | `dashboard/admin/page.tsx` | ✅ Completo (movimientos recientes) |
| `GET /workers/:id/contracts` | Sí | `workers/[id]/page.tsx` | ✅ Completo |
| `GET /reports/projects/:id/financial-summary` | Sí | `dashboard/admin/page.tsx`, `projects/[id]/page.tsx` | ✅ Completo |
| `POST /projects/:projectId/estimations` | Sí | `dashboard/resident/page.tsx` | ✅ Completo (subir estimación) |

---

## 2. Funcionalidades incompletas

### 2.1 PATCH Worker sin NSS

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| Backend acepta NSS en PATCH | ✅ | `workers.controller.ts` línea 307: `if (body.nss !== undefined) input.nss = body.nss` |
| Formulario de edición incluye NSS | ❌ | `projects/[id]/workers/page.tsx` líneas 174-181: solo envía `name`, `position`, `weeklySalary` |
| Input NSS en formulario | ❌ | No existe campo NSS en el modal de edición de trabajador |

**Prioridad:** MEDIO  
**Recomendación:** Agregar campo NSS al formulario de edición en `projects/[id]/workers/page.tsx` y enviarlo en el PATCH.

---

### 2.2 Página de proyecto: utilidad vs profit

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| Backend devuelve `income` y `profit` | ✅ | `financial-summary` incluye ambos |
| Tipo `FinancialSummary` en frontend | ❌ | `projects/[id]/page.tsx` líneas 113-121: no incluye `income` ni `profit` |
| UI muestra utilidad real | ❌ | Muestra `utilidad = total - cost` (margen presupuestario), no `profit = income - totalCost` |

**Prioridad:** ALTO  
**Recomendación:** Actualizar tipo `FinancialSummary` y mostrar `income` y `profit` en la barra de presupuesto.

---

### 2.3 Contratos bulk no persisten

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| POST /contracts/bulk envía workerId | ✅ | `ContractGenerationModal.tsx`: workersPayload incluye workerId |
| Backend crea registros Contract | ❌ | `contract.controller.ts` generateBulkContracts: solo devuelve PDF, no crea Contract |
| GET /workers/:id/contracts | ✅ | Endpoint correcto, pero no verá contratos generados por bulk |

**Prioridad:** MEDIO  
**Recomendación:** Modificar `generateBulkContracts` para crear registros `Contract` por cada trabajador (como hace `generateContract` unitario).

---

## 3. Funcionalidades no expuestas (BLOQUEANTES)

### 3.1 POST /projects/:projectId/income — Registrar anticipo/ingreso manual

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| Endpoint existe | ✅ | `projects.routes.ts` |
| UI para registrar anticipo | ❌ | **NO EXISTE** |
| UI para registrar estimación cobrada manual | ❌ | **NO EXISTE** |

**Prioridad:** **CRÍTICO / BLOQUEANTE**  
**Impacto:** El sistema de ingresos reales está implementado en backend pero el usuario no puede registrar anticipos ni ingresos manuales desde la interfaz.

**Recomendación:** Crear UI en página de proyecto o dashboard admin:
- Formulario: monto, subtype (anticipo | estimacion), concepto
- Ruta sugerida: `projects/[id]` o modal en dashboard

---

### 3.2 POST /projects/:projectId/estimations/:estimationId/mark-paid — Marcar estimación como cobrada

| Aspecto | Estado | Detalle |
|---------|--------|---------|
| Endpoint existe | ✅ | `estimations.routes.ts` |
| UI para marcar como pagada | ❌ | **NO EXISTE** |
| Lista de estimaciones con isPaid | Parcial | Resident dashboard muestra estimaciones pero sin acción "Marcar cobrada" |

**Prioridad:** **CRÍTICO / BLOQUEANTE**  
**Impacto:** Las estimaciones se pueden subir pero no marcar como cobradas. El flujo de ingresos reales queda incompleto.

**Recomendación:** 
- Agregar lista de estimaciones en página de proyecto (admin) o sección financiera
- Botón "Marcar como cobrada" con input de monto real cobrado
- Mostrar estado `isPaid` en la lista

---

## 4. Bugs detectados

### 4.1 Proyecto: utilidad incorrecta

**Archivo:** `frontend/app/(app)/projects/[id]/page.tsx`  
**Línea:** ~293  
**Problema:** Se muestra `utilidad = total - cost` (margen presupuestario) en lugar de `profit = income - totalCost` (utilidad real).  
**Prioridad:** ALTO

---

### 4.2 FinancialSummary desactualizado

**Archivo:** `frontend/app/(app)/projects/[id]/page.tsx`  
**Líneas:** 113-121  
**Problema:** El tipo `FinancialSummary` no incluye `income`, `profit`, `incomeBreakdown`, `costBreakdown`.  
**Prioridad:** MEDIO

---

### 4.3 Posibles errores 500 en dashboard

**Causas probables:**
- `financial-summary` o `financial-movements` fallan si el proyecto no tiene movimientos (groupBy con subtype null en PostgreSQL)
- `resident-summary` puede fallar si no hay estimaciones
- Falta de `organizationId` en headers

**Recomendación:** Revisar logs del backend al cargar dashboard; los `.catch(() => null)` en el frontend ocultan errores.

---

## 5. Resumen por prioridad

### CRÍTICO (BLOQUEANTE)
1. **Registrar ingreso (anticipo/estimación):** Sin UI para POST /projects/:id/income
2. **Marcar estimación como cobrada:** Sin UI para POST .../estimations/:id/mark-paid

### ALTO
3. **Utilidad real en página de proyecto:** Mostrar profit (income - cost) en lugar de margen
4. **Tipo FinancialSummary:** Incluir income, profit en projects/[id]

### MEDIO
5. **NSS en formulario de edición de trabajador:** Agregar campo y enviar en PATCH
6. **Contratos bulk:** Persistir Contract al generar bulk para que aparezcan en /workers/:id/contracts
7. **Diagnóstico de 500:** Revisar causas de errores en dashboard

---

## 6. Endpoints auditados

| Endpoint | Método | UI | Archivo |
|----------|--------|-----|---------|
| `/projects/:projectId/income` | POST | ❌ | — |
| `/projects/:projectId/estimations/:estimationId/mark-paid` | POST | ❌ | — |
| `/workers/:id/contracts` | GET | ✅ | `workers/[id]/page.tsx` |
| `/projects/:projectId/financial-movements` | GET | ✅ | `dashboard/admin/page.tsx` |
| `/projects/:projectId/costs` | GET | ✅ | `dashboard/resident/page.tsx` |
| `/reports/projects/:id/financial-summary` | GET | ✅ | `dashboard/admin/page.tsx`, `projects/[id]/page.tsx` |

---

## 7. Flujo de datos dashboard

| Dashboard | Endpoints usados | Duplicación |
|-----------|------------------|-------------|
| Admin | financial-summary, resident-summary, financial-movements (por proyecto) | No hay duplicación; cada proyecto hace 4 llamadas en paralelo |
| Resident | resident-summary, orders, costs | No hay duplicación |
| Proyecto [id] | financial-summary, resident-summary | Correcto; income/profit no se usan aún |
