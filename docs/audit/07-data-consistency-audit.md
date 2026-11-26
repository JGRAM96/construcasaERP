# 07 — Consistencia de datos

**Base:** `backend/prisma/schema.prisma`, `payrollLedgerSync.ts` (referenciado en payroll), `orders.service.ts`, modelo financiero.

## Modelos y relaciones clave

- **`MaterialOrder`** → `Project` → implícitamente org vía `Project.organizationId`. **No hay `organizationId` en `MaterialOrder`** — integridad org depende de **FK a proyecto** y de queries correctas.
- **`Payroll`** → `Project` solamente; totales en `Payroll.totalAmount` e ítems en `PayrollItem` (montos, INFONAVIT, IMSS, etc.).
- **`FinancialMovement`** → `organizationId` + `projectId` con **relación compuesta** a `Project` (`projectId, organizationId`) — alineado con movimientos contables por obra/org.
- **`SupplierPayment`** (si existe en schema completo) enlazado a pedidos/compras — revisar migraciones para FKs y `onDelete`.

## Inconsistencias y riesgos

### 1) Nómina vs ledger financiero

- Existe **`PayrollLedgerInconsistencyError`** y respuesta HTTP 409 en `payroll.controller.ts` — el sistema **reconoce** desalineación entre nómina y movimientos.
- **Riesgo:** estados intermedios si falla mitad de una transacción o job en background.

### 2) Pedidos y pagos

- `MaterialPurchase.totalAmount`, facturas `order_invoices`, pagos a proveedores — la coherencia **total pagado vs compra** se enriquece en servicio (`getPaymentSummariesForOrders` en `orders.service.ts`); no está forzada por un único constraint CHECK a nivel SQL para todos los casos.

### 3) Materiales

- Catálogo / búsqueda (`materials`) vs líneas de pedido con texto libre (`materialName`) — **no hay FK** a catálogo en ítems de pedido (por diseño flexible) → posibles **inconsistencias de nomenclatura** y reporting.

### 4) Contratos duales

- `Contract` (genérico) vs `WorkerContract` (plantilla laboral) — riesgo de **duplicación semántica** y de referencias cruzadas si la UI mezcla flujos.

### 5) Tabla legada `UserPlan`

- Marcada `@deprecated` en schema — datos históricos; **riesgo** si algún código aún la consulta para límites (debe estar migrado a billing por organización).

## Constraints faltantes (revisión estática)

- Sin análisis exhaustivo de migraciones: revisar **unique** donde negocio lo exija (p. ej. un recibo por ítem si aplica).
- **`WorkerDocument`:** unicidad `(workerId, documentType)` — bien; integridad org vía `Worker.organizationId`.

## Corrupción de datos

- **Baja probabilidad** por PK/FK estándar; **mayor riesgo** es **lógica** (ledger vs nómina, pagos duplicados en réplicas) y **jobs** que reintentan sin idempotencia explícita.
