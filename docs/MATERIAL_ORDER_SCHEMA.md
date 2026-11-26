# Material Order Schema — Multi-Item Design

Database schema for construction material orders supporting multiple line items per order.

---

## 1. Entity Overview

| Entity            | Purpose                                   |
|-------------------|--------------------------------------------|
| **MaterialOrder** | Order header (project, status, creator)    |
| **MaterialOrderItem** | Line items (material, quantity per item) |
| **MaterialPurchase**  | Purchase data when order is purchased     |
| **FinancialMovement**| Ledger entry when purchase is recorded    |

---

## 2. Table Definitions

### MaterialOrder

| Column       | Type        | Nullable | Description                |
|-------------|-------------|----------|----------------------------|
| id          | UUID        | NO       | Primary key                |
| project_id  | UUID        | NO       | FK → projects              |
| status      | ENUM        | NO       | pending, approved, purchased, invoiced |
| created_by  | UUID        | NO       | FK → users                 |
| notes       | TEXT        | YES      | Order-level notes          |
| created_at  | TIMESTAMP   | NO       | Creation timestamp         |

### MaterialOrderItem

| Column        | Type        | Nullable | Description              |
|--------------|-------------|----------|---------------------------|
| id           | UUID        | NO       | Primary key               |
| order_id     | UUID        | NO       | FK → material_orders      |
| material_name| VARCHAR     | NO       | Material description      |
| unit         | VARCHAR     | NO       | Unit (bulto, m³, etc.)    |
| quantity     | DECIMAL     | NO       | Quantity                  |
| note         | TEXT        | YES      | Line-level note           |

### MaterialPurchase

| Column      | Type        | Nullable | Description                  |
|------------|-------------|----------|------------------------------|
| id         | UUID        | NO       | Primary key                  |
| order_id   | UUID        | NO       | FK → material_orders (unique)|
| total_amount | DECIMAL   | NO       | Total purchase amount        |
| invoice_url| VARCHAR     | YES      | URL/path to invoice PDF      |
| created_at | TIMESTAMP   | NO       | When purchase was recorded   |

---

## 3. Entity-Relationship Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              Project                                         │
│  id, name, organization_id, ...                                             │
└─────────────────────────────────────────────────────────────────────────────┘
         │
         │ 1:N
         ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           MaterialOrder                                      │
│  id, project_id, status, created_by, notes, created_at                        │
│  status: pending | approved | purchased | invoiced                           │
└─────────────────────────────────────────────────────────────────────────────┘
         │                                    │
         │ 1:N                                │ 1:1
         ▼                                    ▼
┌─────────────────────────────┐    ┌─────────────────────────────────────────┐
│     MaterialOrderItem        │    │          MaterialPurchase                │
│  id, order_id               │    │  id, order_id, total_amount, invoice_url, │
│  material_name, unit        │    │  created_at                              │
│  quantity, note             │    │                                          │
└─────────────────────────────┘    └─────────────────────────────────────────┘
                                                      │
                                                      │ reference
                                                      ▼
                                         ┌─────────────────────────────────────┐
                                         │      FinancialMovement              │
                                         │  id, project_id, organization_id    │
                                         │  type: material                     │
                                         │  reference_id (order_id)             │
                                         │  concept, amount, created_at        │
                                         └─────────────────────────────────────┘
```

---

## 4. Mermaid ER Diagram

```mermaid
erDiagram
    Project ||--o{ MaterialOrder : "has"
    MaterialOrder ||--o{ MaterialOrderItem : "contains"
    MaterialOrder ||--o| MaterialPurchase : "has"
    User ||--o{ MaterialOrder : "creates"
    
    MaterialPurchase }o--o| FinancialMovement : "triggers"
    Project ||--o{ FinancialMovement : "has"
    
    Project {
        uuid id PK
        string name
        uuid organization_id
    }
    
    MaterialOrder {
        uuid id PK
        uuid project_id FK
        enum status
        uuid created_by FK
        text notes
        timestamp created_at
    }
    
    MaterialOrderItem {
        uuid id PK
        uuid order_id FK
        string material_name
        string unit
        decimal quantity
        text note
    }
    
    MaterialPurchase {
        uuid id PK
        uuid order_id FK "unique"
        decimal total_amount
        string invoice_url
        timestamp created_at
    }
    
    FinancialMovement {
        uuid id PK
        uuid project_id FK
        uuid organization_id
        enum type "material"
        uuid reference_id "order_id"
        string concept
        decimal amount
        timestamp created_at
    }
    
    User {
        uuid id PK
        string email
    }
```

---

## 5. Relations Summary

| From              | To                 | Relation    | Cascade         |
|-------------------|--------------------|-------------|-----------------|
| Project           | MaterialOrder      | 1 : N       | ON DELETE CASCADE |
| MaterialOrder     | MaterialOrderItem  | 1 : N       | ON DELETE CASCADE |
| MaterialOrder     | MaterialPurchase   | 1 : 1       | ON DELETE CASCADE |
| User              | MaterialOrder      | 1 : N       | (created_by)    |
| MaterialOrder     | FinancialMovement  | reference   | —               |

---

## 6. FinancialMovement Integration

When a purchase is recorded (MaterialPurchase created):

1. Create **FinancialMovement**:
   - `type` = `material`
   - `projectId` = from MaterialOrder
   - `organizationId` = from Project
   - `referenceId` = MaterialOrder.id (or MaterialPurchase.id)
   - `concept` = e.g. "Compra de materiales - Pedido #X"
   - `amount` = MaterialPurchase.total_amount (negative or as cost)

2. This movement reduces the project budget in reports.

---

## 7. Cascading Delete with Projects

```
Project (delete)
    │
    ├── MaterialOrder (ON DELETE CASCADE)
    │       │
    │       ├── MaterialOrderItem (ON DELETE CASCADE)
    │       │
    │       └── MaterialPurchase (ON DELETE CASCADE)
    │
    └── FinancialMovement (ON DELETE CASCADE)
```

**Delete flow:**

1. Deleting a **Project** cascades to:
   - All **MaterialOrders** for that project
   - All **FinancialMovements** for that project

2. Deleting a **MaterialOrder** cascades to:
   - All **MaterialOrderItems** for that order
   - The **MaterialPurchase** (if any) for that order

3. **FinancialMovement** rows linked to the project are deleted when the project is deleted. Movements that reference a MaterialOrder (via `referenceId`) are project-scoped, so they are removed with the project.

**Note:** FinancialMovement does not have an FK to MaterialOrder; it uses `referenceId` as a soft reference. When Project is deleted, FinancialMovements with that `projectId` are cascade-deleted because of the Project → FinancialMovement relation.

---

## 8. Status Flow

```
pending ──► approved ──► purchased ──► invoiced
   │            │            │            │
   │            │            │            └── MaterialPurchase + FinancialMovement exist
   │            │            └── MaterialPurchase created here
   │            └── Ready for purchase
   └── Items added, awaiting approval
```
