# Auditoría de entorno — Render / variables (RBAC y Supabase)

**Objetivo:** Describir la configuración que afecta permisos y el despliegue, con base en **código fuente** y **documentación del repo**. Los valores **concretos de producción en Render** no están versionados; deben confirmarse en el panel de Render o mediante verificación en runtime (ver § Verificación).

**Fecha:** abril 2026.

---

## 1. Variables buscadas — cómo las usa el código

### `RBAC_ENFORCE` / `RBAC_LOG_ONLY`

Implementación en `backend/src/core/middleware/requirePermission.ts`:

| Variable | Condición en código | Efecto |
|----------|---------------------|--------|
| **`RBAC_ENFORCE`** | `process.env.RBAC_ENFORCE === 'true'` | Si es **`true`**, el middleware consulta `RolePermission` y puede responder **403**. |
| **`RBAC_LOG_ONLY`** | `process.env.RBAC_LOG_ONLY === 'true'` | Si es **`true`**, se registran ALLOW/DENIED pero **siempre** se llama a `next()` (no bloquea). |
| **Ambas ausentes / distintas de `'true'`** | `!shouldEnforce() && !isLogOnly()` | **`next()` sin consultar la tabla** — las rutas que solo dependen de este middleware **no aplican RBAC por tabla**. |

Conclusión normativa:

1. **¿RBAC “activo” en producción?** Solo si **`RBAC_ENFORCE` está exactamente en `'true'`** (string). Cualquier otro valor (`false`, vacío, ausente) → **no hay enforcement** por `requirePermission`, salvo **`RBAC_LOG_ONLY=true`** que sí ejecuta comprobaciones pero **no deniega**.
2. **¿Modo log-only?** Solo si **`RBAC_LOG_ONLY === 'true'`**. En ese caso los permisos se evalúan y loguean; **no hay 403** por este middleware.

### `DATABASE_URL` / `DIRECT_URL`

En `backend/prisma/schema.prisma`:

- **`DATABASE_URL`**: conexión principal (runtime; típicamente pooler Supabase, p. ej. puerto **6543** con `pgbouncer`).
- **`DIRECT_URL`**: `directUrl` de Prisma — conexión **directa** (p. ej. puerto **5432**) para migraciones y operaciones que el pooler no soporta.

**Nota de consistencia en el repo:** `backend/.env.example` documenta **`DIRECT_DATABASE_URL`**, pero Prisma espera la variable **`DIRECT_URL`** según el schema. En Render hay que definir **`DIRECT_URL`** (o un alias que la aplicación/CI inyecte como `DIRECT_URL`) para que `prisma migrate` y el cliente se alineen.

### `SUPABASE_URL` / clave tipo “SUPABASE_KEY”

En código (`backend/src/core/supabase/client.ts`):

- **`SUPABASE_URL`**
- **`SUPABASE_SERVICE_ROLE_KEY`** (no existe literal **`SUPABASE_KEY`** en el backend auditado; si en otros sistemas se dice “Supabase key”, en esta app el nombre correcto es **`SUPABASE_SERVICE_ROLE_KEY`** para el service role).

Sin **`SUPABASE_URL`** + **`SUPABASE_SERVICE_ROLE_KEY`**, Auth/Storage del lado servidor degradan (mensaje de advertencia en cliente Supabase).

---

## 2. ¿Hay diferencias entre local y producción?

**No inferibles desde el repositorio.** Lo habitual:

| Aspecto | Local (`.env` desarrollo) | Producción (Render) |
|---------|---------------------------|----------------------|
| `RBAC_ENFORCE` | A menudo **no definido** o `false` para velocidad | Debe alinearse con política de seguridad (`docs/P0_DEPLOY_CHECKLIST.md` sugiere **`true`** y **`RBAC_LOG_ONLY=false`**) |
| `DATABASE_*` | Credenciales de proyecto dev/staging | Credenciales del proyecto Supabase de prod |
| Pool vs direct | Misma separación conceptual (`DATABASE_URL` vs `DIRECT_URL`) | Igual; valores distintos |

Para comparar **local vs prod** hay que leer **dos fuentes**: archivo `.env` local (no versionado) y **Environment** del servicio web en Render.

---

## 3. ¿Qué pasaría si `RBAC_ENFORCE=true` hoy?

Impacto **inmediato** en rutas que usan `requirePermission(resource, action)`:

- Usuarios cuyo rol normalizado **no tenga** fila en `RolePermission` para ese recurso → **403** (p. ej. rol `member`: no hay matriz para `member`).
- Acciones con flag en tabla en **false** → **403**.
- Rutas **sin** `requirePermission` → **sin cambio** por esta variable (siguen dependiendo de auth, org, planes, validaciones en servicios, etc.).

Riesgos:

- **Picos de 403** en flujos que la UI asumía permitidos (documentado en varias auditorías: RBAC inconsistente por ruta).
- **`RBAC_LOG_ONLY=true` + `RBAC_ENFORCE=true`**: el código sigue evaluando permisos; si log-only está activo, **sigue sin bloquear** — revisar que no queden ambos mal combinados en prod.

Recomendación operativa antes de activar: prueba por rol (`admin`, `residente`, `compras`, `owner`), revisión de rutas críticas y monitorización de logs JSON `component: 'rbac'`.

---

## 4. Render: ¿múltiples instancias? ¿`InMemoryJobQueue`?

### Instancias / réplicas

- El repo **no** fija número de réplicas (no hay `render.yaml` en la auditoría previa de infra).
- **Dónde verlo:** Render Dashboard → servicio web → **Scaling** (instancias/replicas).

### `InMemoryJobQueue`

- Implementación: `backend/src/core/jobs/inMemoryJobQueue.ts` — cola **FIFO en memoria del proceso**.
- **`payrollQueue`**: instancia global en el mismo proceso.

**Riesgo con varias instancias:**

- Un trabajo encolado en la memoria de **instancia A** no existe en **instancia B**.
- Si el cliente hace polling o siguiente request a otra instancia (balanceador), puede observarse **trabajos “perdidos”**, duplicados aparentes o estados inconsistentes según el flujo.
- Documentación interna ya lo marca (`docs/system-audit/15-infrastructure.md`: cola en memoria no segura con réplicas).

**Mitigación habitual:** una sola instancia para el backend que ejecuta esta cola, o migración a cola externa (Redis, etc.) antes de escalar horizontalmente.

Variables relacionadas expuestas en `readiness` del endpoint admin (ver § Verificación): `PAYROLL_QUEUE_CONCURRENCY`, `PAYROLL_QUEUE_MAX_PENDING`.

---

## 5. Estado “real” del entorno — límites de esta auditoría

| Dato | Estado |
|------|--------|
| Valores exactos de Render (RBAC, URLs, keys) | **No leídos desde este repo** — Requiere Dashboard Render o API/MCP con workspace seleccionado. |
| Comportamiento efectivo de RBAC | **Determinista desde código** — Ver § 1. |
| Nombre Prisma de URL directa | **`DIRECT_URL`** en schema (no confundir solo con el nombre `DIRECT_DATABASE_URL` del ejemplo). |

---

## 6. Riesgos de cambiar configuración

| Cambio | Riesgo |
|--------|--------|
| Activar `RBAC_ENFORCE=true` sin prueba | 403 masivos, soporte; roles sin matriz (`member`) rotos. |
| Dejar `RBAC_LOG_ONLY=true` en prod | Permisos “evaluados” en log pero **sin bloqueo** — brecha de seguridad percibida. |
| Quitar/errar `DATABASE_URL` | Caída total de API Prisma. |
| Errar `DIRECT_URL` en migraciones | Fallos `prisma migrate deploy`; drift schema. |
| Rotar mal `SUPABASE_SERVICE_ROLE_KEY` | JWT/Storage fallan según ruta. |
| Subir réplicas sin rediseño de cola | Jobs de nómina/PDF en memoria **no compartidos** entre procesos. |

---

## 7. Verificación práctica

1. **Render:** Dashboard → servicio → **Environment** — comprobar `RBAC_ENFORCE`, `RBAC_LOG_ONLY`, `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
2. **Runtime (platform admin):** respuesta JSON de **`GET /admin/operations`** incluye `readiness.rbacEnforce`, `readiness.rbacLogOnly`, `queue` (estado `payrollQueue`). Requiere usuario **platform admin** (`authenticateUser` + `requirePlatformAdmin`).
3. **Checklist interno:** `docs/P0_DEPLOY_CHECKLIST.md` — `RBAC_ENFORCE=true` y `RBAC_LOG_ONLY=false`.

---

## Referencias en código

- Middleware RBAC: `backend/src/core/middleware/requirePermission.ts`
- Prisma datasource: `backend/prisma/schema.prisma` (`DATABASE_URL`, `DIRECT_URL`)
- Supabase server client: `backend/src/core/supabase/client.ts`
- Ejemplo env (parcial): `backend/.env.example`
- Readiness admin: `backend/src/modules/admin/admin.controller.ts` (`getAdminOperations`)
