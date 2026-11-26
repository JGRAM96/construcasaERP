# Material Order UI Specification

Frontend UI specification for multi-material construction orders.

---

## 1. Create Order Modal

### Fields

| Field      | Type        | Required | Description                           |
|-----------|-------------|----------|---------------------------------------|
| project   | Select      | Yes      | Project dropdown (or pre-selected)    |
| notes     | Textarea    | No       | General notes for the order           |

### Items Table

| Column    | Type        | Required | Description                                |
|-----------|-------------|----------|--------------------------------------------|
| material  | Autocomplete| Yes      | Search material catalog                    |
| unit      | Text        | Yes      | Unit of measure (e.g. bulto, kg)           |
| quantity  | Number      | Yes      | Quantity                                   |
| note      | Text        | No       | Per-item note                              |

### Actions

- **+ Add item row** — Adds a new empty row to the items table
- User can add unlimited rows
- Minimum 1 item required to submit

### Layout Example

```
┌─────────────────────────────────────────────────────────────────┐
│  Nuevo pedido de material                                    [X] │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Proyecto *                                                      │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Obra Norte - Cliente ABC                               ▼ │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                  │
│  Notas                                                           │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Urgente para cimentación                                 │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                  │
│  Materiales                                                      │
│  ┌──────────────────────────────────────────────────────────────────────────┐
│  │ Material *      │ Unidad * │ Cantidad * │ Nota                     │   │
│  ├──────────────────────────────────────────────────────────────────────────┤
│  │ Cemento gris... │ bulto    │ 50         │ Para colado              │ [x] │
│  │ Arena          │ m³       │ 3.5        │                          │ [x] │
│  │ [Buscar...]    │ [___]    │ [___]      │ [________________]       │ [x] │
│  └──────────────────────────────────────────────────────────────────────────┘
│                                                                  │
│  [+ Añadir línea]                                                │
│                                                                  │
│                              [Cancelar]  [Crear pedido]          │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. Order List UI

### Per-Order Display

Each order card/row shows:

| Element      | Description                                              |
|--------------|----------------------------------------------------------|
| Status badge | Color-coded pill: Pendiente / Aprobado / Comprado / Facturado |
| Item count   | Number of line items (e.g. "3 materiales")                |
| Notes        | Truncated notes preview (if any)                         |

### Layout Example

```
┌─────────────────────────────────────────────────────────────────────────┐
│  Pedidos de material                          [+ Nuevo pedido]           │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │ #ORD-001   [Pendiente]  3 materiales                    [...]    │  │
│  │ Urgente para cimentación · Proyecto: Obra Norte                   │  │
│  └─────────────────────────────────────────────────────────────────┘  │
│                                                                          │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │ #ORD-002   [Aprobado]   5 materiales                    [...]    │  │
│  │ Pedido acero y varilla · Proyecto: Obra Norte                    │  │
│  └─────────────────────────────────────────────────────────────────┘  │
│                                                                          │
│  ┌─────────────────────────────────────────────────────────────────┐  │
│  │ #ORD-003   [Comprado]   2 materiales                    [...]    │  │
│  │ Cemento y cal · Proyecto: Obra Sur                                │  │
│  └─────────────────────────────────────────────────────────────────┘  │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Status Update Modal

### When Status → Purchased

On transitioning to **purchased**, a modal must open:

| Field              | Type         | Required | Description                |
|--------------------|--------------|----------|----------------------------|
| total purchase amount | Currency | Yes      | Total amount spent         |
| invoice upload     | File (PDF)   | No       | Attach invoice document    |

### Layout Example

```
┌─────────────────────────────────────────────────────────────────┐
│  Registrar compra                                            [X] │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Al marcar este pedido como "Comprado" debes registrar          │
│  el monto total y opcionalmente la factura.                     │
│                                                                  │
│  Monto total (MXN) *                                            │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │ $ 15,500.00                                               │  │
│  └─────────────────────────────────────────────────────────┘  │
│                                                                  │
│  Factura (PDF)                                                  │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │  [Arrastra o haz clic para subir]                         │  │
│  │  o   factura-ferreteria-001.pdf  [x]                       │  │
│  └─────────────────────────────────────────────────────────┘  │
│                                                                  │
│                              [Cancelar]  [Confirmar]             │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. Behaviour

- **Status change always requires modal confirmation**
- User selects next status → modal opens
- User confirms (and enters required data if purchased) → status updates
- Cancel closes modal without changing status

### Flow

```
User clicks "Aprobar" / "Comprado" / "Facturado"
         ↓
Modal opens (with purchase fields if → purchased)
         ↓
User fills data (if required) and confirms
         ↓
API PATCH + optional purchase data
         ↓
Order list refreshes
```

---

## 5. Permissions

| Action           | residente | compras | admin |
|------------------|-----------|---------|-------|
| Create orders    | ✅        | ❌      | ✅    |
| View orders      | ✅        | ✅      | ✅    |
| Approve orders   | ❌        | ✅      | ✅    |
| Register purchase| ❌        | ✅      | ✅    |
| Mark invoiced    | ❌        | ❌      | ✅    |
| Full control     | ❌        | ❌      | ✅    |

- **residente:** Create orders only
- **compras:** Approve and register purchases
- **admin:** Full control (create, approve, purchase, invoice)

---

## Summary

| Screen / Component | Purpose                                      |
|--------------------|----------------------------------------------|
| Create Order Modal | New order with project, notes, items table   |
| Order List         | List orders with status, item count, notes   |
| Status Update Modal| Confirm status change + purchase data when → purchased |
| Permissions        | Role-based visibility of buttons/actions     |
