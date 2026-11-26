# Validación pre-migración — RBAC multi-tenant (`RolePermission`)

**Objetivo:** Registrar evidencia del código sobre dependencias de una **matriz global** (`role_permissions` sin `organization_id`) y qué **dejaría de comportarse como hoy** si se introduce aislamiento por organización en modelo y consultas.

**Alcance:** Solo inventario y análisis de ruptura potencial. **Sin propuestas de diseño ni solución.**

**Fecha:** abril 2026.

---

## 1. ¿Existe lógica que asuma permisos globales?

**Sí.** El comportamiento actual es explícitamente **instancia única** de matriz:

| Ubicación | Evidencia |
|-----------|-----------|
| `permissions.service.ts` | `listAllPermissions()` hace `findMany()` **sin `where`** — tabla completa. |
| `permissions.service.ts` | `getPermissionsForRole(role)` filtra solo por **`role`**, sin organización. |
| `permissions.service.ts` | `updatePermission(id, …)` usa **`where: { id }`** — correcto para PK global hoy; la lista previa para editar viene de respuestas globales. |
| `requirePermission.ts` | `findFirst({ where: { role: normalizedRole, resource } })` — **dos columnas**, sin `organizationId`. |
| `payroll.controller.ts` | `memberCanCreateContracts` replica consulta `role` + `resource: 'contracts'` sin organización. |

La UI admin (`GET /permissions` como cuenta admin) asume **una sola matriz** para configurar la app; los no-admin cargan permisos del rol vía **`GET /permissions/me`** (`getPermissionsForRole`), igualmente **globales** respecto a org.

---

## 2. ¿Hay seeds que sobrescriban permisos?

| Artefacto | ¿Toca `seed` principal? |
|-----------|-------------------------|
| `backend/prisma/seed.ts` | **No** importa ni ejecuta `seedRolePermissions`. |
| `backend/src/scripts/seedRolePermissions.ts` | **Sí** — `upsert` por claves acordes al modelo actual (`role` + `resource` vía `findFirst` + `upsert`). Sobrescribe flags (`canView`, …) en cada corrida. |

No aparece en `backend/package.json` como script estándar de deploy; es ejecución **manual/explicit**. Aun así, cualquier pipeline que lo invoque seguiría asumiendo **matriz única global**.

---

## 3. ¿Hay endpoints que dependan de permisos globales?

**Todos los que consumen la tabla sin dimensión de tenant:**

| Endpoint / flujo | Dependencia |
|------------------|-------------|
| `GET /permissions` | Admin: `listAllPermissions()` — dump global. |
| `GET /permissions/me` | `getPermissionsForRole(req.role)` — por rol solo. |
| `PATCH /permissions/:id` | `updatePermission(id)` — PK global hoy; selección de fila desde UI alimentada por listados anteriores. |
| Cualquier ruta con `requirePermission(…)` | Lectura `RolePermission` por `(role, resource)` en middleware — global. |
| Handlers en `payroll.controller.ts` que llaman `memberCanCreateContracts` | Misma lectura global cuando `RBAC_ENFORCE===true`. |

El frontend (`useUserRole` / `usePermissions`) construye la matriz desde **`GET /permissions/me`** y la pantalla de configuración desde **`GET /permissions`** + **`PATCH /permissions/:id`** — todo ello **sin concepto de org en la respuesta de permisos** más allá del header de organización en las peticiones HTTP.

---

## 4. Búsqueda: uso de `rolePermission` fuera de `requirePermission`

| Archivo | Uso |
|---------|-----|
| `permissions.service.ts` | `findMany`, `update` — núcleo API REST de permisos. |
| `payroll.controller.ts` | `findFirst` — paralelo a RBAC de contratos. |
| `seedRolePermissions.ts` | `findFirst`, `upsert` — seed. |
| `requirePermission.ts` | `findFirst` — middleware HTTP. |

**No hay joins SQL ni relaciones Prisma** desde otros modelos hacia `RolePermission` (tabla desconectada del grafo de relaciones multi-tenant).

---

## 5. Lógica hardcodeada por rol (relacionada con RBAC)

Distinta de la tabla pero acoplada conceptualmente:

| Archivo | Notas |
|---------|--------|
| `permissions.service.ts` | `normalizeRole` → `owner`/`admin` → matriz `admin`; lista `RESOURCES` / `ROLES`. |
| `frontend/hooks/useUserRole.ts` | `APP_RESOURCES`, `normalizeRole`, `buildPermissionsMatrix`. |
| `backend/.../accountRole.ts` | `isAccountAdminRole`, conjunto `KNOWN_ROLES`. |
| `payroll.controller.ts` | `normalizeRoleForPerm` + duplicación de chequeo `contracts.canCreate`. |

---

## 6. Simulación (añadir `organizationId` al modelo y datos por tenant)

**Sin especificar estrategia de migración**, estos puntos **dejan de ser válidos tal cual**:

### Consultas Prisma que hoy “casaban” una fila y dejarían de hacerlo o cambiarían semántica

| Consulta actual | Problema si hay una fila por `(organizationId, role, resource)` |
|-----------------|------------------------------------------------------------------|
| `findMany()` sin `where` (`listAllPermissions`) | Devuelve **todas las organizaciones** — explosión de filas; UI admin y orden esperado dejan de coincidir con “una matriz”. |
| `findMany({ where: { role } })` (`getPermissionsForRole`) | Devuelve **12 × N organizaciones** (orden de magnitud) en lugar de ~12 filas — **matriz de frontend incorrecta** (recursos duplicados por merge). |
| `findFirst({ where: { role, resource } })` (`requirePermission`, `memberCanCreateContracts`) | **Varias filas candidatas** — semántica de `findFirst` no garantizada; riesgo de flag efectivo **equivocado** salvo orden estable explícito. |
| `upsert`/`findFirst` del seed por `(role, resource)` | Clave lógica insuficiente — colisión entre tenants o escritura en fila incorrecta. |

### Endpoints / comportamientos que “romperían” respecto al comportamiento actual implícito

Definición de **romper** aquí: respuesta distinta a la esperada por clientes actuales, datos inconsistentes en UI, denegaciones incorrectas, o errores de aplicación/ORM.

| Área | Riesgo funcional |
|------|------------------|
| `GET /permissions/me` | Matriz por recurso **incorrecta o incompleta** si la consulta por rol devuelve más de una fila por recurso. |
| `GET /permissions` (admin) | Listado **multi-org mezclado** sin cambiar contrato de respuesta. |
| `PATCH /permissions/:id` | Sigue siendo por UUID; filas nuevas por org tendrían IDs distintos — rotura indirecta si la UI/admin lista filas mezcladas o admins editan ID de otra org por copiar/pegar o bugs de lista. |
| Todas las rutas con `requirePermission` | Evaluación de permiso **potencialmente errática** hasta que la consulta incluya org estable (p. ej. más denegaciones o más permitidos según fila elegida). |
| Handlers de nómina que usan `memberCanCreateContracts` | Misma línea que middleware — **incoherencia** entre gate HTTP de contratos y esta función auxiliar si solo uno se actualiza. |
| `frontend` — `buildPermissionsMatrix` | Asume **como mucho una fila útil por `resource`**; duplicados por recurso **pisan** entradas en el objeto (orden dependiente). |

---

## 7. Dependencias ocultas y efectos colaterales

| Tipo | Descripción |
|------|-------------|
| **Contrato API implícito** | Respuesta de permisos no incluye `organizationId`; el cliente no discrimina matrices por tenant en estado local más allá del header en requests. |
| **IDs en PATCH** | Los IDs de fila son los únicos ancla para edición; una migración que duplique matriz por org multiplica filas y rompe la suposición “lista plana = una instalación”. |
| **`RBAC_ENFORCE`** | Si el middleware y `memberCanCreateContracts` divergen en cómo resuelven fila, hay **comportamiento distinto** en la misma petición (middleware vs lógica interna). |
| **Tests** | `backend/tests/security/crossOrganizationAccess.test.ts` mockea `requirePermission`; los tests **no validan** matriz por org ni consultas reales a `RolePermission`. |
| **Escaneo `scanPrismaTenantSafety.mjs`** | **Excluye** explícitamente `seedRolePermissions.ts` del análisis — no alertará sobre futuros cambios ahí. |
| **Documentación histórica** | Varios docs (`docs/RBAC_*.md`, `system-audit` previos) describen matriz **global** — desalineación hasta actualizarlos en una fase posterior (fuera del alcance “solo ruptura”). |

---

## 8. Lista de puntos que romperían — **por archivo** (nivel de riesgo)

Riesgo interpretado como probabilidad/impacto de **fallo funcional o seguridad percibida** al introducir `organizationId` **sin** coordinar cambios en ese mismo archivo.

| Archivo | Qué asume global hoy | Riesgo |
|---------|----------------------|--------|
| `backend/src/modules/permissions/permissions.service.ts` | `listAllPermissions`, `getPermissionsForRole`, `updatePermission` | **Crítico** |
| `backend/src/core/middleware/requirePermission.ts` | `findFirst` por `role` + `resource` | **Crítico** |
| `backend/src/modules/construction/payroll/payroll.controller.ts` | `memberCanCreateContracts` (`findFirst`) | **Alto** |
| `backend/src/scripts/seedRolePermissions.ts` | `findFirst`/`upsert` por rol-recurso | **Crítico** (datos / reaplicación) |
| `backend/prisma/schema.prisma` (`model RolePermission`) | `@@unique([role, resource])`, sin FK org | **Crítico** (schema + migración de datos) |
| `backend/src/modules/permissions/permissions.controller.ts` | Orquesta servicios arriba; admin lista vs rol | **Alto** (contratos HTTP) |
| `backend/src/modules/permissions/permissions.routes.ts` | Monta rutas que dependen del stack anterior | **Medio** (enrutado estable; lógica aguas arriba) |
| `frontend/hooks/useUserRole.ts` | `GET /permissions/me`, matriz por recurso único | **Alto** |
| `frontend/src/app/(app)/config/permissions/page.tsx` | `GET /permissions`, `PATCH /permissions/:id` | **Alto** |
| Cualquier `*.routes.ts` que importe `requirePermission` | Sin cambios de código local si solo cambia implementación interna; si middleware falla, **todas** esas rutas se comportan mal | **Alto** (alcance transversal) |
| `frontend` páginas/consumidores de `usePermissions()` | Dependen de forma única por recurso | **Medio** (síntomas vía API rota) |

---

## 9. Cierre

Los datos actuales en BD pueden permanecer **consistentes** tras añadir columnas y filas si la migración de datos es ordenada; este documento solo confirma que **el código aplicado hoy no está preparado para una matriz por organización** sin tocar los puntos listados: el sistema **interpreta** `RolePermission` como **global por despliegue**.
