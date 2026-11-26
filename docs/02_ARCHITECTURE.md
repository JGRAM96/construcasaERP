# ARCHITECTURE

## Backend

Estructura modular:

- construction/
  - payroll
  - workers
  - orders
  - subcontracts
  - reports

- contracts/
- pdf/

---

## Frontend

App Router:

- /dashboard
- /projects
- /payroll
- /workers
- /config

---

## DB

Relaciones clave:

- Project
  → Payroll
  → Orders
  → Subcontracts

- Payroll
  → PayrollItems
  → Workers

---

## Multi-tenant

Todos los datos dependen de:

```text
organizationId

---