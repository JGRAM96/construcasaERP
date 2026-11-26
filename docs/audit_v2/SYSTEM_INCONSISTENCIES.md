# Inconsistencias del sistema — permisos, seed, UI y backend

## 1. Permisos definidos en BD/seed pero **no** aplicados en middleware de rutas

Los recursos existen en `RolePermission` (seed `backend/src/scripts/seedRolePermissions.ts` + tabla Prisma) y en `GET /permissions/me`, pero **no** tienen `requirePermission` en los routers correspondientes:

| Recurso | Ejemplo de endpoints sin RBAC middleware |
|---------|------------------------------------------|
| `workers` | Todos bajo `/projects/.../workers` y `/workers` |
| `payroll` | Todos bajo `/projects/.../payroll` y `/payroll` |
| `attendance` | GET/PUT `/projects/:projectId/attendance` |
| `reports` | GET `/reports/projects/:id/financial-summary` |
| `contracts` | `/contracts/*`, plantillas |
| `orders` | GET listado/detalle, DELETE, POST invoice |
| `projects` | GET listado, GET detalle, PATCH, GET costs/movements |

**Efecto:** La matriz de permisos **solo afecta la UI** (y endpoints que sí usan middleware). Si `RBAC_ENFORCE` no está activo, incluso las rutas “protegidas” no niegan.

---

## 2. `RBAC_ENFORCE` — enforcement desactivado por defecto

`requirePermission` solo niega si `process.env.RBAC_ENFORCE === 'true'`.

Sin esa variable, **todas** las rutas que invocan `requirePermission` **permiten** la acción tras autenticación (salvo lógica en controlador).

**Hallazgo crítico** para auditoría de seguridad.

---

## 3. Recurso `contracts` en seed vs UI/backend/hook

- **Seed:** matriz `contracts` por rol.
- **`permissionsToFlags`:** **no** expone ningún flag para `contracts`.
- **Backend:** contratos y plantillas usan plan (`planGuardContracts`, `ensureUserPlan`) y auth; **no** `requirePermission('contracts', ...)`.
- **Frontend:** `config/contracts`, listados de contratos usan `isAdmin` / `canViewProjects`, no permisos `contracts.*`.

**Inconsistencia:** La fila `contracts` en `/config/permissions` **no gobierna** el acceso real a generación/listado de contratos.

---

## 4. `financial` vs `reports` en el hook

- **`canViewFinancialDashboard`** = `reports.canView` (no `financial.canView`).
- **Seed:** `reports.canView` solo **admin**; `financial.canView` true para admin, residente y compras.

**Efecto:** Un usuario con `financial.canView` en BD pero `reports.canView` false **no** ve el dashboard financiero en UI como está implementado hoy.

---

## 5. Ingresos de obra (`POST /projects/:projectId/income`)

| Capa | Regla |
|------|--------|
| Backend (con RBAC activo) | `requirePermission('financial','canApprove')` |
| Seed | `financial.canApprove` = true solo **admin** |
| UI (`projects/[id]/page.tsx`) | Botón si **`isAdmin`** |

**Inconsistencia potencial:** Si se otorga `financial.canApprove` en BD a un rol que no sea admin/owner en UI, el usuario **no** vería el botón pero podría llamar al API (si RBAC lo permite) o al revés según implementación futura.

---

## 6. `owner` en frontend vs backend RBAC

- **Frontend:** `owner` es rol distinto en `useUserRole`; `isAdmin` incluye `owner`.
- **`requirePermission`:** `owner` → normalizado a `admin` → **bypass total** sin consultar `RolePermission`.

**Efecto:** Owner siempre pasa middleware RBAC; los flags de BD no aplican a owner en rutas con `requirePermission`.

---

## 7. Lectura de permisos para rol `owner` en API

`permissions.service.ts` — `normalizeRole`: `owner` → `admin` al buscar `getPermissionsForRole`.

El seed crea filas para `admin`, no para `owner`. El owner recibe en `/permissions/me` los permisos del rol **admin**.

---

## 8. Flags definidos en `usePermissions` pero no usados en `.tsx`

| Flag | Problema |
|------|----------|
| `canManageEstimations` | No hay referencias en componentes; flujos de estimación usan `canViewEstimations` / `canMarkEstimationPaid` o nada (resident dashboard). |
| `canUploadInvoices` | Igual que `orders.canApprove`; **ningún** `.tsx` usa el nombre `canUploadInvoices`. |

---

## 9. Backend sin validación RBAC alineada con seed — casos extremos

- **Eliminar pedido:** `DELETE /orders/:id` sin middleware; seed niega `orders.canDelete` a todos — irrelevante porque no existe flag delete en práctica.
- **PATCH proyecto:** sin `projects.canEdit` pese a existir en tabla.
- **Materiales:** `GET /materials/search` **sin** `authenticateUser` en router.
- **Legal:** `GET /legal/variables` sin `authenticateUser` en cadena de middleware del router (validar controlador).

---

## 10. Seed vs matriz real en producción

- El script **upsert** sobrescribe flags al ejecutarse.
- Cambios manuales en UI de permisos (`PATCH /permissions/:id`) persisten hasta el próximo seed que haga `update` por mismo `role`+`resource`.

**Diferencia seed vs “uso real”:** el seed define intención inicial; organizaciones pueden diverger vía `/config/permissions`. No hay otra fuente de verdad automatizada.

---

## 11. UI `/config/permissions` — etiquetas vs servicio

`RESOURCE_LABELS` en `config/permissions/page.tsx` incluye recursos alineados con `permissions.service` (incluye `financial` como “Finanzas / ingresos” en el archivo actual).

Si se añade un recurso nuevo en Prisma pero no en `RESOURCE_LABELS`, la UI mostraría claves crudas — comprobar al añadir recursos.

---

## 12. Resumen de brechas UI ↔ backend (para priorizar)

| Área | UI | Backend |
|------|-----|---------|
| Listado pedidos | Sin gate `canViewOrders` en página proyecto | GET sin RBAC |
| Eliminar pedido | Botón visible sin permiso | DELETE sin RBAC |
| Nómina / trabajadores / asistencia | Gates por flags | Sin `requirePermission` |
| Resumen financiero | `reports.canView` vía hook | GET report sin RBAC |
| Contratos | Plan + rol aproximado | Sin RBAC recurso contracts |

---

*Fin SYSTEM_INCONSISTENCIES.md*
