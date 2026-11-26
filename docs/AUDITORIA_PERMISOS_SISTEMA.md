# Auditoría del Sistema de Permisos

**Fecha:** 2025  
**Objetivo:** Alinear roles con funcionalidades actuales.

---

## 1. Tabla de permisos por recurso y rol

### Workers

| Acción      | Recurso | admin | residente | compras |
|------------|---------|:-----:|:---------:|:-------:|
| Ver        | workers | ✅    | ✅        | ✅      |
| Crear      | workers | ✅    | ✅        | ❌      |
| Editar     | workers | ✅    | ✅        | ❌      |
| Eliminar   | workers | ✅    | ❌        | ❌      |
| Aprobar    | workers | ❌    | ❌        | ❌      |

### Payroll

| Acción      | Recurso | admin | residente | compras |
|------------|---------|:-----:|:---------:|:-------:|
| Ver        | payroll | ✅    | ✅        | ❌      |
| Crear      | payroll | ✅    | ❌        | ❌      |
| Editar     | payroll | ✅    | ❌        | ❌      |
| Eliminar   | payroll | ❌    | ❌        | ❌      |
| Aprobar    | payroll | ❌    | ❌        | ❌      |

### Contracts

| Acción      | Recurso  | admin | residente | compras |
|------------|----------|:-----:|:---------:|:-------:|
| Ver        | contracts| ✅    | ❌        | ❌      |
| Crear      | contracts| ✅    | ❌        | ❌      |
| Editar     | contracts| ❌    | ❌        | ❌      |
| Eliminar   | contracts| ❌    | ❌        | ❌      |
| Aprobar    | contracts| ❌    | ❌        | ❌      |

### Financial

| Acción      | Recurso  | admin | residente | compras |
|------------|----------|:-----:|:---------:|:-------:|
| Ver        | financial| ✅    | ✅        | ✅      |
| Crear      | financial| ❌    | ❌        | ❌      |
| Editar     | financial| ❌    | ❌        | ❌      |
| Eliminar   | financial| ❌    | ❌        | ❌      |
| Aprobar    | financial| ✅    | ❌        | ❌      |

*Nota: `financial.canApprove` controla: registrar ingresos, marcar estimación como pagada.*

### Subcontracts

| Acción      | Recurso     | admin | residente | compras |
|------------|-------------|:-----:|:---------:|:-------:|
| Ver        | subcontracts| ✅    | ✅        | ✅      |
| Crear      | subcontracts| ✅    | ✅        | ❌      |
| Editar     | subcontracts| ✅    | ❌        | ❌      |
| Eliminar   | subcontracts| ✅    | ❌        | ❌      |
| Aprobar    | subcontracts| ✅    | ❌        | ❌      |

*Nota: `subcontracts.canApprove` controla agregar/eliminar pagos.*

---

## 2. Recurso Reports (Dashboard financiero)

| Acción | Recurso | admin | residente | compras |
|--------|---------|:-----:|:---------:|:-------:|
| Ver    | reports | ✅    | ❌        | ❌      |

*`reports.canView` = `canViewFinancialDashboard` (resumen financiero del proyecto).*

---

## 3. Cobertura RBAC en backend

| Módulo       | Rutas con requirePermission | Estado                                      |
|--------------|----------------------------|---------------------------------------------|
| **workers**  | Ninguna                    | ⚠️ Sin RBAC                                 |
| **payroll**  | Ninguna                    | ⚠️ Sin RBAC                                 |
| **contracts**| Ninguna                    | ⚠️ Sin RBAC (solo planGuard)               |
| **subcontracts** | 5 rutas                 | ✅ RBAC aplicado                             |
| **orders**   | 2 rutas (create, approve)  | ✅ RBAC aplicado                             |
| **projects** | 3 rutas (create, delete, income) | ✅ RBAC aplicado                      |
| **estimations** | 1 ruta (mark-paid)      | ✅ RBAC aplicado                             |
| **organization** | 1 ruta                  | ✅ RBAC aplicado                             |

---

## 4. Mapeo Frontend (usePermissions)

| Flag del Frontend         | Mapeo API                              |
|---------------------------|----------------------------------------|
| canViewWorkers            | workers.canView                        |
| canManageWorkers          | workers.canCreate \|\| canEdit \|\| canDelete |
| canManagePayroll          | payroll.canCreate \|\| canEdit \|\| canDelete |
| canViewFinancialDashboard | **reports.canView** (no financial)     |
| canManageSubcontracts     | subcontracts.canView \|\| canCreate \|\| canEdit \|\| canDelete |
| canCreateSubcontracts     | subcontracts.canCreate                |
| canApproveSubcontractPayments | subcontracts.canApprove           |
| canDeleteSubcontracts     | subcontracts.canDelete                |
| canApproveOrders          | orders.canApprove                      |
| canCreateOrders           | orders.canCreate                       |

**Contratos:** No hay flag explícito para contracts en usePermissions. El acceso a contratos se controla por `planGuard` (plan de usuario).

---

## 5. Inconsistencias detectadas

### 5.1 Workers: backend sin RBAC

- **Problema:** Todas las rutas de workers (`/workers/*`, `/projects/:id/workers/*`) solo usan `authenticateUser` y `attachOrganizationId`. Cualquier miembro de la organización puede crear, editar y eliminar trabajadores.
- **Impacto:** Alto. Un residente o compras podría modificar datos que no debería.
- **Recomendación:** Añadir `requirePermission('workers', 'canCreate')` en POST, `requirePermission('workers', 'canEdit')` en PATCH, `requirePermission('workers', 'canDelete')` en DELETE.

### 5.2 Payroll: backend sin RBAC

- **Problema:** Ninguna ruta de payroll usa `requirePermission`. Cualquier miembro puede generar nóminas, editar items, cerrar, generar recibos.
- **Impacto:** Alto. Un residente podría generar/editar nóminas aunque tenga `payroll.canCreate: false` y `payroll.canEdit: false`.
- **Recomendación:** Añadir permisos en: generate (canCreate), replace (canEdit), close (canEdit), update items (canEdit), receipts (canView o canEdit).

### 5.3 Contracts: sin RBAC y sin flag en frontend

- **Problema:** Las rutas de contratos no usan `requirePermission`. Solo existe `planGuard` (plan activo). El seed define `contracts` con permisos, pero no se aplican.
- **Impacto:** Medio. Un residente con `contracts.canCreate: false` podría generar contratos si tiene plan activo.
- **Recomendación:** Añadir `requirePermission('contracts', 'canCreate')` en POST generate, preview, bulk. Añadir `requirePermission('contracts', 'canView')` en GET.

### 5.4 Financial vs Reports

- **Problema:** `canViewFinancialDashboard` usa `reports.canView`, no `financial.canView`. El residente tiene `financial.canView: true` pero `reports.canView: false`, por lo que no ve el dashboard financiero. Es consistente pero el nombre puede confundir.
- **Impacto:** Bajo.
- **Recomendación:** Documentar claramente: `reports` = ver resumen financiero; `financial` = aprobar ingresos/estimaciones.

### 5.5 Subcontratos: residente con canCreate pero sin canEdit/canDelete

- **Estado:** Consistente con el diseño. Resident puede crear pero no editar, eliminar ni aprobar pagos.

### 5.6 Sidebar: no incluye Subcontratos ni Financial

- **Problema:** El Sidebar no muestra “Subcontratos” ni “Dashboard financiero” como ítems directos. Los subcontratos se acceden desde la pestaña del proyecto; el dashboard financiero desde el proyecto si `canViewFinancialDashboard`.
- **Impacto:** Bajo. Es un tema de UX, no de permisos.

### 5.7 RBAC_ENFORCE

- **Problema:** Si `RBAC_ENFORCE` no es `true`, el middleware `requirePermission` no aplica y permite todo.
- **Impacto:** Crítico en producción.
- **Recomendación:** Verificar que `RBAC_ENFORCE=true` en producción.

---

## 6. Resumen de acciones recomendadas

| Prioridad | Acción |
|-----------|--------|
| Alta      | Añadir RBAC a rutas de **workers** (create, edit, delete) |
| Alta      | Añadir RBAC a rutas de **payroll** |
| Media     | Añadir RBAC a rutas de **contracts** |
| Media     | Confirmar `RBAC_ENFORCE=true` en producción |
| Baja      | Documentar diferencia `reports` vs `financial` |

---

## 7. Matriz completa (todos los recursos)

| Recurso     | admin V/C/E/D/A | residente V/C/E/D/A | compras V/C/E/D/A |
|------------|-----------------|---------------------|-------------------|
| projects   | ✅/✅/✅/✅/❌   | ✅/❌/❌/❌/❌      | ✅/❌/❌/❌/❌     |
| workers    | ✅/✅/✅/✅/❌   | ✅/✅/✅/❌/❌      | ✅/❌/❌/❌/❌     |
| attendance | ✅/✅/✅/❌/❌   | ✅/✅/✅/❌/❌      | ❌/❌/❌/❌/❌     |
| orders     | ✅/✅/❌/❌/✅   | ✅/✅/❌/❌/❌      | ✅/❌/❌/❌/✅     |
| payroll    | ✅/✅/✅/❌/❌   | ✅/❌/❌/❌/❌      | ❌/❌/❌/❌/❌     |
| subcontracts | ✅/✅/✅/✅/✅ | ✅/✅/❌/❌/❌      | ✅/❌/❌/❌/❌     |
| reports    | ✅/❌/❌/❌/❌   | ❌/❌/❌/❌/❌      | ❌/❌/❌/❌/❌     |
| contracts  | ✅/✅/❌/❌/❌   | ❌/❌/❌/❌/❌      | ❌/❌/❌/❌/❌     |
| organization | ✅/❌/✅/❌/❌ | ❌/❌/❌/❌/❌      | ❌/❌/❌/❌/❌     |
| financial  | ✅/❌/❌/❌/✅   | ✅/❌/❌/❌/❌      | ✅/❌/❌/❌/❌     |

V=canView, C=canCreate, E=canEdit, D=canDelete, A=canApprove
