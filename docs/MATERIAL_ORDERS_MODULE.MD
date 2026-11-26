# Material Orders Module

Documentación técnica basada en el análisis del código actual.

---

## 1. Estructura

### Modelos (Prisma)

```
MaterialOrder
  ├── projectId (FK → Project)
  ├── createdById (FK → User)
  ├── status (enum: pending | approved | purchased | invoiced)
  ├── notes
  └── items (MaterialOrderItem[])
  └── purchase (MaterialPurchase?, 1:1)

MaterialOrderItem
  ├── orderId (FK → MaterialOrder)
  ├── materialName
  ├── unit
  ├── quantity
  └── note

MaterialPurchase
  ├── orderId (FK → MaterialOrder, unique)
  ├── totalAmount
  ├── invoiceUrl
  └── createdAt
```

### Relación con proyectos

- Cada pedido pertenece a un **proyecto** (`projectId`).
- El proyecto pertenece a una **organización**.
- El acceso se valida con `verifyProjectAccess(projectId, organizationId)`.

---

## 2. Flujo

### Estados del pedido

| Estado | Descripción |
|--------|-------------|
| `pending` | Creado, pendiente de aprobación |
| `approved` | Aprobado por compras |
| `purchased` | Comprado (registrada compra con monto y factura) |
| `invoiced` | Factura final adjunta (opcional) |

### Flujo típico

```
1. Residente/Admin crea pedido
   POST /projects/:projectId/orders
   { items: [{ materialName, unit, quantity, note }], notes? }
   → status: pending

2. Compras aprueba
   PATCH /orders/:id/status { status: "approved" }
   → requirePermission('orders', 'canApprove')

3. Compras registra compra
   PATCH /orders/:id/status { status: "purchased", totalAmount, invoiceUrl? | invoiceBase64? }
   → Crea MaterialPurchase
   → Crea FinancialMovement (type: material)
   → status: purchased

4. (Opcional) Adjuntar factura final
   POST /orders/:id/invoice { invoiceFileUrl? | invoiceFile? }
   → Actualiza MaterialPurchase.invoiceUrl si se envía
   → status: invoiced
```

---

## 3. Facturación

### MaterialPurchase

- **1:1** con MaterialOrder.
- Campos: `totalAmount`, `invoiceUrl`, `createdAt`.
- Se crea al pasar a `purchased` (no antes).

### FinancialMovement

- Al registrar compra (`registerPurchase`) se crea un `FinancialMovement`:
  - `type: 'material'`
  - `referenceId: orderId`
  - `concept: 'Compra materiales pedido'`
  - `amount: totalAmount`

### Control de pagos

- **No existe** modelo de "pago" o "cuenta por pagar".
- No hay estado "pagado" vs "por pagar".
- `MaterialPurchase` y `FinancialMovement` registran el monto y la factura, pero no el pago efectivo.

### Proveedor (supplier)

- `AddInvoiceInput` incluye `supplier` pero **no se usa** en `addOrderInvoice`.
- El controller pasa `supplier: ''`.
- No hay tabla ni relación con proveedores.

---

## 4. Problemas detectados

1. **Supplier no utilizado:** El campo `supplier` en la interfaz no se persiste ni se usa.
2. **Sin cuentas por pagar:** No hay modelo para registrar pagos realizados.
3. **Una factura por pedido:** MaterialPurchase es 1:1. No hay soporte para varias facturas por pedido.
4. **addOrderInvoice vs registerPurchase:** `addOrderInvoice` actualiza `invoiceUrl` y pasa a `invoiced`. En `purchased` ya se puede subir factura vía `registerPurchase`. La distinción entre "factura al comprar" y "factura final" no está clara en el modelo.

---

## 5. Preparación para expansión

### Para agregar suppliers

- Crear modelo `Supplier` (organizationId, name, phone, email, etc.).
- Añadir `supplierId` opcional en `MaterialOrder` o `MaterialPurchase`.
- Persistir `supplier` en el flujo de compra.

### Para cuentas por pagar

- Crear modelo `AccountsPayable` o `Payment` vinculado a `MaterialPurchase` o `FinancialMovement`.
- Campos: `paidAt`, `amount`, `paymentMethod`, etc.
- Estado en purchase/order: `paid` vs `unpaid`.

### Para facturas pagadas

- Añadir estado `paid` en el flujo.
- O crear `Payment` con FK a `MaterialPurchase` y marcar la compra como pagada cuando exista pago.

### Impacto estimado

- **Suppliers:** Nuevo modelo, migración, CRUD, selector en UI de pedidos.
- **Cuentas por pagar:** Nuevo modelo, cambios en FinancialMovement o modelo dedicado, UI de listado y registro de pagos.
- **Facturas pagadas:** Extensión del flujo actual con estado `paid` y posible relación con `Payment`.
