# Auditoría crítica — aislamiento de datos multi-tenant

**Objetivo:** Inventariar puntos donde un cliente autenticado podría **acceder o influir en datos de otra organización** (IDOR, fugas lógicas), con foco en **`findUnique` / `update` / `delete` / `upsert`** y rutas HTTP relacionadas.

**Metodología:** revisión estática del código en `backend/src` (abril 2026). No sustituye pentest ni revisión de RLS en Supabase.

**Leyenda:**

| Clase | Significado |
|--------|-------------|
| **SEGURO** | El acceso queda acotado por `organizationId`, relación `project → organizationId`, o validación equivalente explícita en el mismo flujo. |
| **DEPENDE DEL CONTEXTO** | La operación usa **solo `id`** en Prisma, pero el flujo anterior obtuvo ese id mediante consulta ya acotada (p. ej. transacción interna). Riesgo residual si se refactoriza mal. |
| **INSEGURO** | Ausencia de vínculo tenant en la consulta o en la política HTTP, o superficie explícita para enumeración/acceso cruzado. |

**Sin propuestas de solución** (solo hallazgos).

---

## A. Capa Prisma (recordatorio arquitectónico)

Para modelos en `ORGANIZATION_SCOPED_MODELS`, **`findUnique` / `update` / `delete` / `upsert` no reciben inyección automática de `organizationId`** en `prismaOrganizationMiddleware.ts`. El aislamiento depende del **servicio/controlador**.

Cualquier uso futuro de esas operaciones **solo con `{ id }`** sobre entidades tenant-scoped, sin comprobación manual, es clasificable como **INSEGURO** o **DEPENDE** según el archivo.

Referencia: `docs/system-audit/20-prisma-supabase-isolation-audit.md`.

---

## B. Lista priorizada — superficies críticas

### B.1 — **INSEGURO** / crítico operativo

| # | Archivo(s) | Hallazgo | Riesgo |
|---|------------|----------|--------|
| 1 | `backend/src/modules/storage/storage.controller.ts` + `backend/src/core/storage/storageSignedUrl.service.ts` | **POST `/storage/signed-url`** acepta cualquier URL pública del proyecto Supabase que cumpla hostname/bucket; **no comprueba** que el `path` del objeto pertenezca a `req.organizationId` (p. ej. prefijo `{organizationId}/…`). Un usuario autenticado podría solicitar una URL firmada para una ruta de objeto de **otra** organización si conoce o adivina la URL pública. | **Crítico** (IDOR lógico sobre firma de acceso a objetos) |

### B.2 — **INSEGURO** / crítico de modelo (no IDOR de fila de negocio, pero fuga lógica global)

| # | Archivo(s) | Hallazgo | Riesgo |
|---|------------|----------|--------|
| 2 | `backend/src/core/middleware/requirePermission.ts` + `backend/src/modules/permissions/permissions.service.ts` | Lecturas `RolePermission` **solo por `(role, resource)`** o listados globales — matriz **única por instancia**. Cambiar permisos desde la UI admin afecta **todas** las organizaciones; no hay aislamiento RBAC por tenant. | **Alto** (violación de política multi-tenant esperada; ya relacionado con RBAC global) |
| 3 | `backend/src/modules/construction/payroll/payroll.controller.ts` | `memberCanCreateContracts` consulta la misma tabla global por rol — coherente con §B.2; no es IDOR de proyecto, pero **no distingue tenants** en permisos. | **Alto** (modelo de amenaza RBAC, no fila de proyecto) |

### B.3 — **DEPENDE DEL CONTEXTO** (patrones `where: { id }` tras validación previa)

Operaciones que **sí** usan `update`/`delete` por PK solo, típicamente **dentro** de flujos donde el id ya se resolvió con `project`, `organizationId` o `findFirst` acotado:

| Archivo | Operación representativa | Por qué «depende» |
|---------|--------------------------|-------------------|
| `backend/src/modules/construction/workers/workers.service.ts` | `workerContract.update({ where: { id: contractId } })` | Precedido de `findFirst` con `project: { organizationId }`. |
| `backend/src/modules/construction/payroll/payroll.service.ts` | `payroll.delete({ where: { id: payrollId } })` dentro de `replacePayroll` | Precedido de `findFirst` con `payrollId`, `projectId`, `project.organizationId`. |
| `backend/src/modules/construction/payroll/attendancePayrollSync.service.ts` | `payrollItem.update({ where: { id: item.id } })` | `item` proviene de sincronización sobre nómina cargada con `project` + `organizationId`. |

**Riesgo:** **Medio** como categoría — son seguros **mientras** no se reutilicen estos bloques sin la consulta previa.

---

## C. Módulos revisados con patrón explícito **SEGURO** (muestra representativa)

Servicios que definen **`verifyProjectAccess(projectId, organizationId)`** y lo usan antes de mutaciones o listados por `projectId`:

- `orders.service.ts`, `workers.service.ts`, `payroll.service.ts`, `attendance.service.ts`, `estimations.service.ts`, `subcontracts.service.ts`, `projects.service.ts`, `resident.service.ts`, `reports.service.ts`, etc.

Patrones recurrentes **SEGUROS**:

- `findFirst` / `findMany` con `where: { id: X, organizationId }` (worker, supplier, project).
- `findFirst` con `project: { organizationId }` para entidades colgadas de proyecto (pedidos, nómina, estimaciones marcadas pagadas).
- `getPayrollById(payrollId, organizationId)` — `findFirst` con `project: { organizationId }`.

**Ejemplo de endpoint coherente:** `workers.controller.ts` — `prisma.worker.findFirst({ where: { id: workerId, organizationId } })` antes de listar contratos.

---

## D. Rutas y dominios sin IDOR obvio en muestra (catálogo / sistema)

| Área | Notas |
|------|--------|
| `legal.controller.ts` — `clause.findUnique` | Catálogo legal **global** por `clauseCode`/id; no es dato tenant. **SEGURO** en el sentido multi-tenant (no hay org). |
| `template.service.ts` — plantillas laborales/genéricas | Catálogo/template global según diseño; revisar aparte si debiera ser tenant (fuera de este alcance IDOR). |
| `billing/*`, `stripe.webhook.ts` | Contexto Stripe/org por ids internos o metadata; **DEPENDE** de configuración Stripe, no de IDs arbitrarios de usuario en todas las ramas. |
| `/admin/*` | Requiere platform admin — **fuera** del modelo «usuario de una org». |

---

## E. Endpoints «críticos» para vigilancia (prioridad de revisión manual)

| Prioridad | Endpoint / grupo | Motivo |
|-----------|-------------------|--------|
| P0 | `POST /storage/signed-url` | Posible IDOR de firma sobre objetos Storage (§B.1). |
| P1 | `GET/PATCH /permissions`, `GET /permissions/me` + todas las rutas con `requirePermission` | RBAC global — sin aislamiento por org (§B.2). |
| P2 | Cualquier nuevo endpoint que agregue `findUnique`/`update`/`delete` solo por `id` UUID | Riesgo sistémico por middleware Prisma (§A). |
| P3 | Cron `/internal/cron/*` | Sin `attachOrganizationId` por diseño; debe seguir sin exponer datos tenant cruzados en handlers (revisión caso a caso si se amplían). |

---

## F. Lista sintética de «queries inseguras» (criterio estricto)

En el sentido **más estricto** («consulta Prisma que por sí sola no garantiza tenant»):

1. **`requirePermission`:** `prisma.rolePermission.findFirst({ role, resource })` — **INSEGURO** para aislamiento RBAC por organización (matriz global).
2. **`permissions.service.ts`:** `findMany` sin `where`; `findMany({ where: { role } })`; `update({ where: { id } })` sin org — **INSEGURO** frente a modelo multi-tenant RBAC.
3. **`payroll.controller.ts` — `memberCanCreateContracts`:** mismo patrón que (1) — **INSEGURO** en ese modelo.
4. **Storage firmado:** la operación de firma **no filtra por org en path** — **INSEGURO** (§B.1).

El resto de `findUnique`/`update`/`delete`/`upsert` revisados en dominios de obra/trabajadores/nómina **entran en SEGURO o DEPENDE DEL CONTEXTO** según las secciones B.3 y C.

---

## G. Nivel de riesgo por archivo (resumen)

| Archivo / grupo | Riesgo orientativo |
|-------------------|---------------------|
| `storage.controller.ts`, `storageSignedUrl.service.ts` | **Crítico** |
| `requirePermission.ts`, `permissions.service.ts`, `permissions.controller.ts` | **Alto** (modelo RBAC global) |
| `payroll.controller.ts` (`memberCanCreateContracts`) | **Alto** (coherencia RBAC; no sustituye revisión de cada handler HTTP) |
| `workers.service.ts`, `payroll.service.ts`, `orders.service.ts`, `estimations.service.ts`, `projects.service.ts`, … (patrón verifyProjectAccess / `organizationId`) | **Bajo–Medio** en muestra auditada; **Medio** si se introduce código nuevo solo por `id` |
| `seedRolePermissions.ts`, jobs internos | **Medio** (operaciones batch; fuera de HTTP pero afectan datos globales) |

---

## H. Limitaciones

- No se ejecutaron pruebas dinámicas ni se enumeraron **todos** los archivos `.ts` línea a línea; el foco fue rutas HTTP sensibles, Storage y permisos.
- **RLS en Postgres/Supabase:** si existiera política RLS adicional, podría mitigar fugas a nivel BD; esta auditoría solo refleja la **capa aplicación** observada.
