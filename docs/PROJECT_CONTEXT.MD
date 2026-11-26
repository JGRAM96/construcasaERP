# TUVIA – AI PROJECT CONTEXT

Este archivo resume todo el contexto técnico y funcional del proyecto para que cualquier IA pueda continuar el desarrollo sin perder información.

---

# 1. Descripción del proyecto

**Tuvia** es un CRM/ERP para gestión de obra enfocado en constructoras pequeñas y medianas en México.

Permite administrar:

- Obras
- Personal
- Asistencias
- Nóminas
- Pedidos de materiales
- Costos reales de obra
- Contratos laborales

Objetivo principal:

Centralizar la operación de obra y calcular **costos reales por proyecto en tiempo real**.

---

# 2. Stack tecnológico

## Backend

Node.js  
Express  
TypeScript  
Prisma ORM  

Infraestructura:

Render → hosting backend  
Supabase → PostgreSQL

---

## Frontend

Next.js (App Router)

Principales páginas:


dashboard
projects
projects/[id]/workers
projects/[id]/attendance
projects/[id]/payroll
projects/[id]/orders
config
contracts


---

# 3. Arquitectura del sistema

Arquitectura multi-tenant basada en organizaciones.


Organization
├ Users
├ Projects
├ Workers
├ Orders
├ Payroll
└ FinancialMovements


Cada request incluye:


organizationId


inyectado por middleware.

---

# 4. Módulos backend

Ubicación:


backend/src/modules


Estructura:


module
├ controller
├ routes
└ service


Principales módulos:


construction/projects
construction/workers
construction/attendance
construction/payroll
construction/material-orders
construction/reports


---

# 5. Base de datos

Motor:

PostgreSQL

ORM:

Prisma

Tablas principales:


users
organizations
organization_users
projects
workers
worker_projects
attendance
payroll
payroll_items
material_orders
financial_movements


---

# 6. Ledger financiero

Sistema contable simplificado para calcular costos de obra.

Tabla:


FinancialMovement


Tipos:


payroll
material
expense
adjustment


Cada movimiento incluye:


projectId
organizationId
concept
amount
referenceId


---

# 7. Flujo financiero

Costo real de obra:


attendance
↓
payroll
↓
financial_movement (payroll)

material_orders
↓
financial_movement (material)


Reporte final:


GET /projects/:projectId/costs


Respuesta:


{
totalCost,
payrollCost,
materialCost
}


---

# 8. Sistema de roles

Tres roles principales:


RESIDENTE
COMPRAS
ADMINISTRATIVO


---

## Residente

Puede:

- ver obras
- registrar asistencia
- crear pedidos
- ver personal

No puede:

- ver salarios
- generar nómina

---

## Compras

Puede:

- ver personal
- generar nómina
- subir facturas
- autorizar pedidos

---

## Administrativo

Control total.

Puede:

- editar permisos
- ver costos
- generar contratos
- gestionar configuraciones

---

# 9. Funcionalidades implementadas

Actualmente funcionando:

✔ Backend deployado en Render  
✔ Base de datos en Supabase  
✔ Migraciones Prisma aplicadas  
✔ Gestión de proyectos  
✔ Gestión de trabajadores  
✔ Registro de asistencias  
✔ Generación de nómina  
✔ Sistema de pedidos  
✔ Ledger financiero  

---

# 10. Infraestructura

Arquitectura actual:


Frontend (Next.js)
↓
Render Backend (Node + Express)
↓
Supabase Pooler
↓
PostgreSQL


Variables importantes:


DATABASE_URL
DIRECT_URL
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY


---

# 11. Estructura del proyecto


/backend
prisma
src
modules

/frontend
app
components
lib

/docs


---

# 12. Problemas recientes resueltos

Render deployment issues:

✔ Migraciones bloqueadas  
✔ Conexión a Supabase  
✔ Configuración de pooler  
✔ Problemas de puerto  
✔ TypeScript PORT type error  

Solución final:


const PORT = Number(process.env.PORT) || 10000
app.listen(PORT, "0.0.0.0")


---

# 13. Próximos desarrollos

Prioridad alta:

1️⃣ Dashboard financiero  
2️⃣ Sistema completo de roles  
3️⃣ Autocompletado de materiales desde CSV  
4️⃣ Configuración avanzada del sistema  
5️⃣ Visualización de costos por obra  

---

# 14. Flujo principal de uso

Usuario crea:


Proyecto
↓
Trabajadores
↓
Asistencias
↓
Nómina
↓
Pedidos
↓
Costos reales


---

# 15. Filosofía del sistema

Tuvia busca ser:


ERP ligero de obra
+
CRM operativo de construcción


Optimizado para:

constructoras pequeñas y medianas en Latinoamérica.

---

# 16. Notas para IA

Este proyecto está en desarrollo activo.

Las prioridades actuales son:

- estabilidad
- claridad del modelo financiero
- experiencia simple para residentes de obra

Cualquier mejora debe mantener:


simplicidad
claridad de datos
flujo natural de obra


Evitar complejidad innecesaria.