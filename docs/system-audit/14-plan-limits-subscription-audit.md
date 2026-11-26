# Auditoría — límites de plan y suscripción

Diagnóstico técnico (sin soluciones) sobre cómo se calculan límites, alcance multi-tenant, suscripción vs trial y el texto **«Has alcanzado el límite de tu plan»**.

---

## 1. Dónde se cargan los datos de plan y uso

| Pieza | Archivo | Rol |
|-------|---------|-----|
| Contexto por petición | `ensureOrganizationPlan` → `loadOrganizationPlanContext(organizationId)` | Asigna `req.organizationPlanContext` |
| Definición numérica BASIC/PRO/ENTERPRISE | `plan.service.ts` → `ORGANIZATION_PLAN_DEFINITIONS` | `maxProjects`, `maxWorkers`, `maxUsers`, flags de módulo |
| Guards HTTP | `planGuard.ts` | Comparan `usage.*` con `definition.*` |

**`ensureActiveSubscription`** no calcula límites de capacidad; solo decide si hay **acceso** a la app por Stripe (`subscriptionStatus`) o trial local (`trialEndsAt`) cuando no aplica la rama Stripe (véase §5).

---

## 2. Cómo se cuentan proyectos, trabajadores y usuarios

Fuente: **`loadOrganizationPlanContext`** (`plan.service.ts`).

### Queries Prisma (una por métrica, en paralelo con `Promise.all`)

| Métrica | Variable en `usage` | Query |
|---------|----------------------|--------|
| Proyectos | `projectCount` | `prisma.project.count({ where: { organizationId } })` |
| Nóminas | `payrollCount` | `prisma.payroll.count({ where: { project: { organizationId } } })` |
| Trabajadores | `workerCount` | `prisma.worker.count({ where: { organizationId } })` |
| Usuarios / miembros | `memberCount`, `users` (duplicado) | `prisma.organizationUser.count({ where: { organizationId } })` |

### Validación de alcance (`organizationId`)

- Todas las cuentas filtran por **`organizationId`** explícito pasado a `loadOrganizationPlanContext`, que viene de **`req.organizationId`** (middleware de org).
- **No** aparecen conteos globales ni omisión del filtro en estas queries — **no se mezclan registros de otras organizaciones** en estos agregados.

**Nota:** `payroll.count` está **indirectamente** acotado por la relación `project.organizationId`; es coherente multi-tenant.

**Nota:** `payrollCount` se calcula en cada carga de contexto pero **no** se usa en `planGuard*` para límites numéricos — solo proyectos, trabajadores y usuarios participan en guards de capacidad.

---

## 3. Límites BASIC (referencia)

Según `ORGANIZATION_PLAN_DEFINITIONS`:

| Recurso | BASIC |
|---------|--------|
| `maxProjects` | **2** |
| `maxWorkers` | **20** |
| `maxUsers` | **2** (filas en `organization_users` de esa org) |

---

## 4. Guards que bloquean con `Plan limit reached`

| Guard | Condición | Mensaje `message` en JSON (backend) |
|-------|-----------|-------------------------------------|
| `planGuardProjectCapacity` | `usage.projectCount >= definition.maxProjects` | `Límite de obras alcanzado (...)` |
| `planGuardWorkerCapacity` | `usage.workerCount >= definition.maxWorkers` | `Límite de trabajadores alcanzado (...)` |
| `planGuardUserCapacity` | `usage.users >= definition.maxUsers` | **`Has alcanzado el límite de usuarios (${maxUsers}) de tu plan`** |

Otros `planGuard*` devuelven **`Plan insuficiente`** (flags `financialAccess`, `contractGeneration`, etc.), no el mismo texto que capacidad.

**Montaje en rutas (ejemplos):**

- `planGuardProjectCapacity`: `projects.routes.ts` — antes de crear proyecto.
- `planGuardWorkerCapacity`: `workers.routes.ts` — antes de crear trabajador.
- `planGuardUserCapacity`: `organization.users.routes.ts` — antes de invitar/añadir miembro.

---

## 5. Suscripción, trial y Stripe (`ensureActiveSubscription`)

Función auxiliar exportada: **`hasSubscriptionAccess(ctx)`** (`ensureActiveSubscription.ts`).

### Rama con suscripción Stripe en BD

- Si **`stripeSubscriptionId`** es no vacío en contexto (`hasStripeLinkedSubscription`):
  - Acceso solo si **`subscriptionStatus`** normalizado está en **`active`** o **`trialing`**.
  - **`trialEndsAt` no se usa** en esta rama (el comentario en `plan.service.ts` lo indica: acceso no viene del trial local cuando hay sub Stripe).

### Rama sin suscripción Stripe vinculada

- Acceso si **`trialEndsAt` > ahora** (`isTrialNotExpired`).

### Comportamiento HTTP cuando **no** hay acceso

- **Bypass:** rutas bajo `/billing/*`, allowlist (`GET /organizations/me`, `POST /billing/create-checkout-session`, `GET /user/plan`), `OPTIONS`.
- Con acceso: `next()`.
- Sin acceso:
  - **GET/HEAD:** en general permitidos **salvo** rutas “de valor” (`isGetHeadValueBlockedPath`) → **402**.
  - **Otros métodos:** **402** `SUBSCRIPTION_REQUIRED`.

**Importante:** esta capa **no** usa límites numéricos de plan (obras/trabajadores/usuarios); solo “¿puede usar la app pagada / trial?”.

---

## 6. Frontend `subscriptionGate.ts`

- **`subscriptionAllowsWrites(org)`** devuelve true si:
  - `subscriptionStatus` ∈ `active` | `trialing`, **o**
  - `trialEndsAt` parseable y **fecha futura**.

**Paridad con backend:**

- El objeto típico en frontend (**`/organizations/me`**) suele traer `subscriptionStatus` y `trialEndsAt`, pero **no** expone **`stripeSubscriptionId`** en el tipo `OrgSubscriptionFields`.
- El backend **ignora** `trialEndsAt` cuando existe **`stripeSubscriptionId`** y el estado no es active/trialing.
- El frontend **sí** puede marcar “permite escrituras” por `trialEndsAt` aunque el backend denegaría — **desalineación posible** entre UI de solo lectura y API **402** en escenarios “Stripe presente pero estado no activo”.

---

## 7. Caso simulado: 1 proyecto, 2 trabajadores, plan BASIC

### Conteos típicos

- `projectCount = 1` → `< maxProjects (2)` → **no** dispara `planGuardProjectCapacity`.
- `workerCount = 2` → `< maxWorkers (20)` → **no** dispara `planGuardWorkerCapacity`.

### Por qué puede aparecer «Has alcanzado el límite de tu plan»

**Título del modal (frontend)**

- Texto fijo en **`PlanUpgradeModalHost.tsx`**: *«Has alcanzado el límite de tu plan»*.
- Se abre cuando **`apiClient`** recibe **403** y **`isPlanUpgradeApiError`** es verdadero: `body.error === "Plan limit reached"` **o** `"Plan insuficiente"` (`planUpgradeError.ts`).
- Es **genérico**: agrupa **obras, trabajadores, usuarios** y **plan insuficiente para función**, no distingue en el título.

**Causa más plausible con 1 proyecto y 2 trabajadores (BASIC)**

- **`maxUsers === 2`**. El conteo es **`organizationUser.count`** (miembros de la org).
- Con **propietario + un usuario invitado** ya hay **2** filas → `currentUsers >= maxUsers` → **`planGuardUserCapacity`** → **`Plan limit reached`** → mismo modal.
- Es decir: **no** tiene por qué estar relacionado con “2 trabajadores”; los trabajadores (`workers`) son otro contador. La confusión habitual es mezclar **usuarios de la cuenta/org** con **trabajadores de obra**.

**Otras causas que muestran el mismo modal (403)**

- Tercer **proyecto** con BASIC ya teniendo 2 obras.
- Trabajadores ≥ 20 (poco probable en el ejemplo).
- Intento de usar módulo con **`Plan insuficiente`** (contratos PRO, financiero, etc.) — mismo modal por código de error.

---

## 8. Race conditions y snapshots

- **`usage`** se calcula **una vez** por ejecución de **`ensureOrganizationPlan`** (al inicio del pipeline de esa petición).
- Dos peticiones **concurrentes** (p. ej. dos invitaciones o dos creaciones de proyecto) pueden leer el **mismo** conteo previo y **ambas** pasar el guard si cada una ve `count === max - 1`; el segundo commit puede superar el límite hasta la siguiente petición — **condición de carrera clásica** sin bloqueo único o constraint único a nivel “cantidad de miembros/plan”.

---

## 9. Queries sin scope (contexto plan)

- Dentro de **`loadOrganizationPlanContext`**, las cuatro queries de conteo están **acotadas por `organizationId`**.
- No se detectaron en este flujo queries de uso de plan **sin** filtro de org.

---

## 10. Flujo real de validación de límites (resumen)

```mermaid
flowchart TD
  A[Petición con JWT + X-Organization-Id] --> B[attachOrganizationId]
  B --> C[ensureOrganizationPlan]
  C --> D[loadOrganizationPlanContext]
  D --> E[count project worker organizationUser payroll scoped]
  E --> F[req.organizationPlanContext]
  F --> G[ensureActiveSubscription]
  G --> H{¿hasSubscriptionAccess?}
  H -->|No| I402[402 salvo GET amplio / allowlist]
  H -->|Sí| J[Ruta / handler]
  J --> K{¿planGuard en ruta?}
  K -->|projectCapacity| L{projectCount >= max?}
  K -->|workerCapacity| M{workerCount >= max?}
  K -->|userCapacity| N{users >= maxUsers?}
  L -->|Sí| P403[403 Plan limit reached]
  M -->|Sí| P403
  N -->|Sí| P403
  K -->|insufficient flags| Q403[403 Plan insuficiente]
```

---

## 11. Causa raíz del síntoma «límite de plan» en el escenario dado

1. **Modal genérico:** el texto **«Has alcanzado el límite de tu plan»** no distingue usuarios vs obras vs trabajadores; cualquier **`Plan limit reached`** o **`Plan insuficiente`** abre el mismo modal.
2. **Para 1 proyecto y 2 trabajadores en BASIC**, el guard que encaja **sin contradicción numérica con proyectos/trabajadores** es el de **usuarios:** **`organizationUser.count >= maxUsers (2)`**.
3. Si el problema fuera otro (p. ej. tercer proyecto), los números del ejemplo no coincidirían; habría que revisar el **403** en red (`body.error` y `body.message`).

---

## 12. Archivos revisados

| Archivo |
|---------|
| `backend/src/core/plans/ensureUserPlan.ts` (`ensureOrganizationPlan`) |
| `backend/src/core/plans/ensureActiveSubscription.ts` |
| `backend/src/core/plans/planGuard.ts` |
| `backend/src/core/plans/plan.service.ts` |
| `frontend/lib/subscriptionGate.ts` |
| `frontend/components/plan/PlanUpgradeModalHost.tsx` |
| `frontend/lib/planUpgradeError.ts` |

---

*Diagnóstico únicamente; sin propuestas de implementación.*
