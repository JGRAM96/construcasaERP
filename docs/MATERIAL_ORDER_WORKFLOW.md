# Material Order Workflow

Flujo completo para la compra de materiales de construcción. El sistema soporta pedidos multi-ítem y seguimiento financiero.

---

## 1. Order lifecycle

### Estados

| Estado    | Descripción                           |
|-----------|---------------------------------------|
| `pending` | Pedido creado, pendiente de aprobación |
| `approved`| Aprobado para compra                  |
| `purchased`| Compra realizada, datos capturados   |
| `invoiced`| Factura adjunta, cierre financiero    |

### Transiciones

```
pending → approved  (admin/compras aprueban)
approved → purchased (compras registra datos de compra)
purchased → invoiced (admin adjunta factura)
invoiced → FINAL
```

| Transición          | Quién puede realizarla | Acción requerida                          |
|---------------------|------------------------|------------------------------------------|
| `pending` → `approved` | admin, compras      | Ninguna (solo confirmar)                 |
| `approved` → `purchased` | compras           | Modal: totalAmount, invoiceFile (PDF)    |
| `purchased` → `invoiced` | admin            | Adjuntar factura al pedido               |

---

## 2. Purchase data capture

Cuando el estado cambia a **purchased**:

1. Se abre un **modal obligatorio** con:
   - **totalAmount** (input numérico) — monto total de la compra
   - **invoiceFile** (subida PDF) — factura del proveedor

2. Los datos se guardan en el pedido (OrderInvoice vinculado al MaterialOrder).

3. El cambio de estado solo se confirma tras guardar correctamente los datos del modal.

4. La información se almacena en:
   - `OrderInvoice.totalAmount`
   - `OrderInvoice.invoiceFileUrl` (ruta del archivo subido)
   - `OrderInvoice.supplier` (opcional, si se captura)

---

## 3. Financial integration

Cuando se guardan los datos de compra:

1. Se crea un **FinancialMovement**:
   - `type` = `material`
   - `amount` = totalAmount
   - `projectId` = proyecto del pedido
   - `organizationId` = organización
   - `referenceId` = orderId (MaterialOrder)
   - `concept` = descripción del pedido/material

2. Este movimiento **reduce el presupuesto disponible** del proyecto.

3. El movimiento se contabiliza en reportes financieros (costos de materiales).

---

## 4. Permissions

| Rol        | Crear pedidos | Aprobar pedidos | Registrar compras | Adjuntar facturas |
|------------|---------------|-----------------|-------------------|-------------------|
| **residente** | ✅            | ❌              | ❌                | ❌                |
| **compras**   | ❌            | ✅              | ✅                | ❌                |
| **admin**     | ✅            | ✅              | ✅                | ✅                |

- **residente:** solo crea pedidos (materiales necesarios por obra).
- **compras:** aprueba pedidos y registra compras (datos de compra y factura intermedia).
- **admin:** control total, incluyendo adjuntar facturas finales.

---

## 5. UI behaviour

### Regla general

Todo cambio de estado **debe abrir un modal**.

### Flujo de usuario

1. El usuario hace clic en el botón de acción (ej. "Aprobar", "Comprado", "Facturado").
2. **Si hay datos obligatorios** (ej. purchased):
   - Se abre el modal con los campos.
   - El usuario completa y confirma.
   - Solo entonces se aplica el cambio de estado.
3. **Si no hay datos obligatorios** (ej. approved):
   - Se abre modal de confirmación.
   - El usuario confirma y se aplica el cambio.
4. El usuario **debe confirmar explícitamente** antes de que el estado cambie.

### Validaciones en el modal

- `totalAmount` > 0 cuando la transición es a `purchased`.
- `invoiceFile` requerido cuando la transición es a `purchased`.
- Botón "Cancelar" cierra el modal sin cambios.

---

## Diagrama del flujo

```
[residente crea pedido]
        │
        ▼
    PENDING ◄───────────────────┐
        │                       │
        │ [admin/compras aprueba]│
        ▼                       │
   APPROVED                     │
        │                       │
        │ [compras: modal con   │
        │  totalAmount + PDF]   │
        ▼                       │
   PURCHASED ──► FinancialMovement (type: material)
        │
        │ [admin adjunta factura]
        ▼
   INVOICED (final)
```

---

## Resumen de implementación

| Componente       | Ubicación                                  |
|------------------|---------------------------------------------|
| Estados          | `MaterialOrderStatus` (Prisma)              |
| Facturas/compra  | `OrderInvoice`                              |
| Movimiento       | `FinancialMovement` (type: material)        |
| Endpoints        | `PATCH /orders/:id/status`, `POST /orders/:id/invoice` |
