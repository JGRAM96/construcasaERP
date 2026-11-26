# Database Runtime State

Documentación técnica basada en el schema Prisma actual.

---

## 1. Tablas

Lista completa de tablas (según `schema.prisma`):

| Tabla | Modelo Prisma | Descripción |
|-------|--------------|-------------|
| users | User | Usuarios (Supabase Auth) |
| user_plans | UserPlan | Plan del usuario (FREE, PLUS, PREMIUM) |
| contracts | Contract | Contratos generados |
| clauses | Clause | Cláusulas legales |
| clause_variables | ClauseVariable | Variables para cláusulas |
| contract_archetypes | ContractArchetype | Arquetipos por tipo |
| contract_templates | ContractTemplate | Plantillas |
| clause_variables_laboral | ClauseVariableLaboral | Variables laborales |
| contract_templates_laboral | ContractTemplateLaboral | Plantillas laborales |
| contract_archetypes_laboral | ContractArchetypeLaboral | Arquetipos laborales |
| quick_contract_sections | QuickContractSection | Secciones contrato rápido |
| quick_contract_clauses | QuickContractClause | Cláusulas contrato rápido |
| quick_contract_variables | QuickContractVariable | Variables contrato rápido |
| quick_contract_form_fields | QuickContractFormField | Campos formulario |
| organizations | Organization | Organizaciones |
| organization_users | OrganizationUser | Membresías (userId, orgId, role) |
| organization_invitations | OrganizationInvitation | Invitaciones pendientes |
| material_catalog | MaterialCatalog | Catálogo de materiales |
| projects | Project | Obras/proyectos |
| estimations | Estimation | Estimaciones por proyecto |
| material_orders | MaterialOrder | Pedidos de materiales |
| material_order_items | MaterialOrderItem | Items del pedido |
| material_purchases | MaterialPurchase | Compra/factura por pedido |
| financial_movements | FinancialMovement | Movimientos financieros |
| workers | Worker | Personal de la organización |
| worker_documents | WorkerDocument | Documentos del worker (RFC, CURP, NSS) |
| worker_projects | WorkerProject | Asignación worker ↔ proyecto |
| attendances | Attendance | Asistencia (workerId, date, present) |
| payrolls | Payroll | Nóminas por proyecto/semana |
| payroll_items | PayrollItem | Items de nómina (worker, días, monto) |
| role_permissions | RolePermission | Permisos por rol y recurso |

---

## 2. Relaciones clave

### Organization (multi-tenant)

```
Organization
  ├── users (OrganizationUser)
  ├── projects
  ├── workers
  ├── contracts
  └── invitations (OrganizationInvitation)
```

### Project

```
Project
  ├── organization (FK)
  ├── residentUser (User, opcional)
  ├── materialOrders
  ├── financialMovements
  ├── workers (WorkerProject)
  ├── payrolls
  └── estimations
```

### Worker

```
Worker
  ├── organization (FK)
  ├── assignments (WorkerProject) → proyectos
  ├── attendances
  ├── payrollItems
  └── documents (WorkerDocument)
```

### MaterialOrder

```
MaterialOrder
  ├── project (FK)
  ├── createdBy (User)
  ├── items (MaterialOrderItem)
  └── purchase (MaterialPurchase, 1:1)
```

### Payroll

```
Payroll
  ├── project (FK)
  └── items (PayrollItem) → Worker
```

---

## 3. Entidades clave — existencia

| Entidad | ¿Existe? | Tabla/Modelo |
|---------|----------|--------------|
| suppliers | **NO** | No hay modelo Supplier ni tabla |
| permissions | **SÍ** | RolePermission |
| workers | **SÍ** | Worker, WorkerProject, WorkerDocument |
| payroll | **SÍ** | Payroll, PayrollItem |
| projects | **SÍ** | Project |

---

## 4. Estructura multi-tenant

**organizationId** aparece en:

- `OrganizationUser` (membresía)
- `Project` (proyecto pertenece a org)
- `Worker` (worker pertenece a org)
- `Contract` (opcional)
- `FinancialMovement` (organizationId)
- `OrganizationInvitation`

**Scope de datos:**

- Projects: filtrados por `organizationId`
- Workers: filtrados por `organizationId`; asignación a proyectos vía `WorkerProject`
- Payroll: vía `Project.organizationId`
- Orders: vía `Project.organizationId`
- Attendance: workers con `organizationId` y asignados al proyecto

---

## 5. Problemas detectados

1. **Suppliers inexistente:** No hay tabla ni modelo. La página de proveedores del frontend espera `GET /suppliers` que no existe en backend.
2. **Attendance sin projectId:** `Attendance` tiene `workerId` y `date` pero no `projectId`. La relación con proyecto es indirecta: Worker → WorkerProject → Project. Un worker puede estar en varios proyectos; la asistencia es global por worker. La lógica de negocio filtra por workers asignados al proyecto.
3. **MaterialPurchase 1:1 con Order:** Un pedido tiene como máximo una compra/factura. No hay soporte para múltiples facturas por pedido.
4. **FinancialMovement sin tabla de pagos:** Hay `type`, `referenceId`, `concept`, `amount` pero no hay modelo de "pago" o "cuenta por pagar". Los movimientos se crean al generar nómina y posiblemente en otros flujos.
5. **RolePermission sin recurso "organization":** El seed incluye workers, payroll, attendance, orders, projects, reports, contracts. La ruta de usuarios de org usa `organization` que puede no estar seedeado.
