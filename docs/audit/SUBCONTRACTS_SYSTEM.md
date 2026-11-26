# Subcontratos — Auditoría técnica

**Modelo:** `Subcontract`, `SubcontractPayment` (Prisma).  
**API:** montaje bajo `/projects/:projectId/subcontracts` y `/subcontracts/:id/...`.

---

## 1. Endpoints

### Bajo proyecto (`projectSubcontractsRouter` — prefijo típico `/projects`)

| Método | Ruta | Permiso explícito |
|--------|------|-------------------|
| `GET` | `/:projectId/subcontracts` | `requirePermission('subcontracts', 'canView')` |
| `POST` | `/:projectId/subcontracts` | `requirePermission('subcontracts', 'canCreate')` |

### Bajo `/subcontracts` (`subcontractsRouter`)

| Método | Ruta | Permiso |
|--------|------|---------|
| `GET` | `/:id` | `requirePermission('subcontracts', 'canView')` |
| `PATCH` | `/:id` | `canEdit` |
| `DELETE` | `/:id` | `canDelete` |
| `POST` | `/:id/payments` | `canApprove` |
| `DELETE` | `/:id/payments/:paymentId` | `canApprove` |

**Nota:** `GET` listado y detalle exigen **`canView`** en middleware (alineado con RBAC). Con `RBAC_ENFORCE` desactivado, el middleware puede no bloquear (comportamiento por env).

---

## 2. Permisos (RBAC) — seed por defecto

Fuente: `backend/src/scripts/seedRolePermissions.ts`.

| Rol | subcontracts |
|-----|----------------|
| **admin** | view, create, edit, delete, approve (todos true según matriz) |
| **residente** | canView, canCreate true; edit/delete/approve false |
| **compras** | canView true; resto false |

*Valores exactos:* `admin` tiene todas las flags en true para subcontratos; `residente` puede ver y crear pero no editar/eliminar/aprobar pagos en seed; `compras` solo ver.

---

## 3. Frontend — dónde debería mostrarse

| Ubicación | Comportamiento esperado |
|-----------|-------------------------|
| **`/projects/[id]`** | Sección “Subcontratos” + enlace en “Acciones” si `canViewSubcontracts`; botón “Nuevo subcontrato” si `canCreateSubcontracts`. |
| **`/projects/[id]/subcontracts`** | Lista, resumen, crear (si create), pagos (si approve), eliminar (si delete). |
| **Dashboard admin** | Gráficos de coste / navegación a subcontratos del proyecto (enlace a ruta de proyecto). |

**Hooks:** `usePermissions()` expone `canViewSubcontracts`, `canCreateSubcontracts`, `canApproveSubcontractPayments`, `canDeleteSubcontracts` (la UI usa `canViewSubcontracts` para visibilidad; no usar `canManage*` para listados).

---

## 4. Por qué “no aparece el botón” o la sección (causas típicas)

| Causa | Explicación |
|-------|-------------|
| **`canViewSubcontracts === false`** | El rol no tiene `subcontracts.canView` en `/permissions/me` o aún no cargó (`permissionsReady`). |
| **Listados** | Usar solo **`canViewSubcontracts`** para mostrar secciones/enlaces; **create** para “Nuevo subcontrato”. |
| **Residente sin permiso contracts** | No afecta subcontratos directamente; son recursos distintos. |
| **Residente sin `canApprove`** | El botón “Agregar pago” no aparece — por diseño del seed. |
| **Rol `compras`** | Puede ver listados si la UI lo permite; crear/editar depende de flags (seed: create false). |

---

## 5. Inconsistencias admin / residente

| Tema | Detalle |
|------|---------|
| **Backend list GET** | No valida `canView` — un cliente podría llamar la API si tiene sesión y org; el **producto** debería alinear middleware `requirePermission('subcontracts','canView')` en `GET /projects/:id/subcontracts` para defensa en profundidad. |
| **Residente** | Seed permite **crear** subcontrato pero no **editar** ni **aprobar pagos** — coherente con “captura básica” pero puede sorprender si el copy dice “gestionar pagos”. |
| **Dashboard** | Admin ve métricas con coste de subcontratos; residente puede no ver `reports` completo según rol — gráficas parciales. |

---

## 6. Resumen operativo

- **Datos:** subcontrato cuelga solo de `projectId`; pagos hijos con tipo (anticipo/avance/finiquito).
- **Costos:** integrados en reportes financieros del proyecto (`subcontractsCost` / `costBreakdown`).
- **UI:** visibilidad depende de **permisos explícitos** (`canView` / `canCreate`), no del string de rol `admin`.

---

*Para cambios de producto, actualizar seed `RolePermission` y/o middleware de listado.*
