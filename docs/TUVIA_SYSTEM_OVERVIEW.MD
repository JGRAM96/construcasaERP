# TUVIA – System Overview

## Descripción

Tuvia es un CRM/ERP para gestión de obra enfocado en constructoras pequeñas y medianas.

El sistema permite controlar:

- Obras
- Personal
- Asistencia
- Nómina
- Pedidos de material
- Compras de material
- Facturación de materiales
- Documentos laborales
- Generación automática de contratos
- Ledger financiero de obra

---

# Arquitectura

Frontend
Next.js 15
React
TypeScript
Tailwind

Backend
Node.js
Express
TypeScript

Base de datos
Supabase
PostgreSQL

ORM
Prisma

Infraestructura

GitHub → CI/CD
Render → Deploy Backend + Frontend
Supabase → Base de datos + Storage

---

# Estructura de entidades

Organization
│
├ Projects
│
├ Workers
│ └ WorkerDocuments
│
├ MaterialOrders
│ ├ MaterialOrderItems
│ └ MaterialPurchase
│
├ Payroll
│
├ Attendance
│
└ FinancialMovements

---

# Roles

admin
compras
residente

Permisos gestionados con RBAC.

---

# Flujo de materiales

Residente crea pedido.

Estado:

pending
approved
purchased

Compras registra:

- monto total
- factura

Esto genera automáticamente:

FinancialMovement

---

# Documentos de trabajadores

Cada trabajador puede tener:

RFC
CURP
NSS

Se guardan como:

texto
archivo PDF o imagen

Se utilizarán posteriormente para:

generación automática de contratos.

---

# Sistema financiero

El ledger financiero se calcula mediante:

FinancialMovement

Tipos:

material
payroll

Esto permitirá generar dashboards de costo de obra.

---

# Estado actual del proyecto

Sistema funcional:

✔ gestión de obras  
✔ trabajadores  
✔ documentos laborales  
✔ pedidos multi-material  
✔ compra con factura  
✔ ledger financiero automático  
✔ edición de compras  

Pendiente:

- dashboard financiero de obra
- presupuesto de obra
- gestión de usuarios
- reportes
- contratos masivos