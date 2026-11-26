# Auditoría end-to-end multi-tenant (trace real)

Trazado de request **frontend → backend → Prisma/DB**, determinación de **`organizationId`** y permisos. **Sin soluciones.**

---

## 1. Frontend

### 1.1 `apiClient.ts`

- **`Authorization: Bearer`** se añade si Supabase devuelve sesión.
- **`X-Organization-Id`** solo si **`options.organizationId`** está definido (`if (options?.organizationId)`).
- **`raw()`** (PDF, etc.) misma regla.

### 1.2 `getApiOptions(organizationId)` (`apiOptions.ts`)

- Devuelve **`{ organizationId }`** si el valor es truthy; si **`null`/`undefined`** → **`undefined`** (sin header de org).

### 1.3 `AppAuthProvider` / `useAppAuthData` (`useUserRole.ts`)

| Pregunta | Respuesta |
|----------|-----------|
| ¿De dónde sale `organizationId`? | Tras **`GET /organizations/me`** (sin header de org), se toma **`const target = orgs[0]`** y **`setOrganizationId(target?.id)`**. Es decir, **la primera entrada del array** devuelto por el backend. **`getOrganizationsForUserInner`** **no** usa `orderBy` — el orden de **`orgs[0]`** es el **implícito** del motor (no garantizado como “la org principal”). |
| ¿Estado global? | **Sí:** React **Context** (`AppAuthContext`), un solo estado por árbol bajo el layout `(app)`. |
| ¿Puede cambiar dinámicamente? | Solo si **`refetchUserRole()`** vuelve a ejecutarse y el **`orgs[0]`** cambia, o si en el futuro se implementara setter de org activa — **en el código actual no hay selector que actualice `organizationId` a otra org distinta de `orgs[0]`**. |
| ¿Se envía siempre `X-Organization-Id`? | **No.** Solo cuando las llamadas usan **`apiClient.*(..., getApiOptions(organizationId))`** u opciones explícitas **y** `organizationId` del contexto **no es null**. Si **`organizationId` es null**, **`getApiOptions`** devuelve `undefined` → **sin header**. |
| ¿Casos sin header? | **`GET /organizations/me`** en `refetchUserRole` usa **`apiClient.get("/organizations/me")` sin segundo argumento** → **no envía** `X-Organization-Id`. Cualquier otro `apiClient` sin `options.organizationId` igual. |

### 1.4 `usePermissions` / `useUserRole`

- Devuelven datos del **contexto**; **`usePermissions(organizationId)`** opcional solo dispara **`warnOrgMismatch`** en desarrollo si el parámetro ≠ org activa del contexto — **no cambia** la org usada en las peticiones.

### 1.5 Simulación: usuario con **2 organizaciones**

**Backend `attachOrganizationId`** (sin header):

- **`organizationUser.findMany`** → **length > 1** → respuesta **400 `ORG_HEADER_REQUIRED`** en rutas que usan `attachOrganizationId`.

Por tanto, las rutas de negocio **requieren** que el cliente envíe **`X-Organization-Id`** cuando hay varias membresías.

**Frontend actual:**

- **`organizationId` activo sigue siendo `orgs[0]`**, no la org elegida en UI salvo que otra parte del código **no auditada aquí** establezca header manualmente o use otro cliente.
- Si la UI muestra “Org B” pero el contexto sigue en **`orgs[0]` (Org A)**, las peticiones con **`getApiOptions(organizationId)`** llevarían header de **Org A** → **desalineación** vista vs datos.

**`GET /organizations/me`** sin header funciona y lista **todas** las orgs del usuario — sirve para poblar el selector, pero **no** cambia solo el estado global sin lógica adicional.

---

## 2. Backend

### 2.1 `authenticateUser`

- Valida JWT Supabase; asigna **`req.user`** (id de Supabase / usuario).
- **No** establece organización.

### 2.2 `attachOrganizationId`

1. Sin **`req.user`** → **401**.
2. Lee **`x-organization-id`** header o **`?organizationId=`**.
3. **Si hay explícito:** **`assertOrganizationAccess(userId, explicitOrgId)`** → si OK, **`req.organizationId`**, **`req.role`** desde **`OrganizationUser`**; **`continueWithOrganizationContextForRequest`** (ALS `organizationId`, `bypass: false`).
4. **Si no hay explícito:**
   - Lista membresías (`orderBy: { createdAt: 'asc' }`).
   - **> 1** → **400** `ORG_HEADER_REQUIRED` (no fallback a una org).
   - **== 1** → usa esa org y rol.
   - **== 0** → **`ensureDefaultOrganizationForUser`** (transacción: crear usuario DB si falta, crear org BASIC + membresía owner o devolver membresía existente).

### 2.3 `requirePermission`

- Consulta **`RolePermission`** por **`(role, resource)`** — **sin `organizationId`** (matriz global).
- Si **`RBAC_ENFORCE`** no es `'true'` (y no modo log-only aplicable), **no bloquea**.

### 2.4 `prismaOrganizationMiddleware`

- Solo modelos en **`ORGANIZATION_SCOPED_MODELS`**.
- **`findUnique` / `update` / `delete` / `upsert`:** **no** inyectan `organizationId`; pasan tal cual.
- **`findMany` / `findFirst` / …:** inyectan **`where` + `organizationId`** cuando hay ALS activo y no bypass.

### 2.5 `organizationContext` (ALS)

- **`continueWithOrganizationContextForRequest`** envuelve el pipeline del request con **`storage.run({ organizationId, bypass: false })`** hasta **`res.finish`/`close`**.
- **`runWithBypassOrganizationScope`:** `bypass: true` — middleware Prisma **no** filtra (bootstrap, listar membresías en `attachOrganizationId`, etc.).

### 2.6 ¿Dónde se rompe el aislamiento?

| Mecanismo | Efecto |
|-----------|--------|
| **`RolePermission`** no es modelo scoped | Consultas **globales** por rol. |
| **`findUnique`/`update` por id** en modelos scoped | Sin inyección automática — **IDOR** si el handler solo usa id. |
| **`Payroll`**, **`MaterialOrder`**, etc. **no** están en `ORGANIZATION_SCOPED_MODELS` | Sin auto-filtro por org en middleware; depende de **join** `project.organizationId` en servicios. |
| **Bypass ALS** | Código interno que usa **`runWithBypassOrganizationScope`** puede leer datos sin filtro de tenant en modelos que sí suelen filtrarse. |

---

## 3. Prisma / DB

### 3.1 `ORGANIZATION_SCOPED_MODELS` (lista actual)

`Attendance`, `Contract`, `ContractTemplateCustom`, `OrganizationUser`, `OrganizationInvitation`, `Project`, `FinancialMovement`, `Worker`, `Supplier`.

### 3.2 Modelos **sin** middleware de org (ejemplos relevantes)

| Modelo | Nota |
|--------|------|
| **`RolePermission`** | Sin `organizationId`; RBAC **global** por `(role, resource)`. |
| **`Payroll`**, **`PayrollItem`**, **`PayrollReceipt`** | Alcance vía **`projectId`** + comprobaciones en servicios. |
| **`Organization`** | Es el propio tenant; consultas suelen ir por id explícito o bypass. |
| **`User`** | Global (usuarios de la app). |
| **`MaterialOrder`** | Por **`projectId`** (no columna org en modelo). |
| **`Estimation`**, **`Subcontract`** | Ligados a proyecto sin `organizationId` en modelo. |

### 3.3 Queries que pueden “cruzar” organizaciones (conceptualmente)

- Cualquier **`prisma.rolePermission.*`** sin filtro adicional → **todo el sistema**.
- **`Payroll.findUnique({ projectId_weekStart })`** sin comprobar que el proyecto pertenece a la org del request → riesgo si el handler no valida (el código de producción suele pasar por **`verifyProjectAccess`** antes).
- **`findUnique`/`update`/`delete`** en modelos **scoped** **sin** validar que **`entity.organizationId === req.organizationId`**.

---

## 4. Diagrama de flujo real

```mermaid
sequenceDiagram
  participant FE as Frontend (AppAuthProvider)
  participant AC as apiClient
  participant API as Express
  participant AU as authenticateUser
  participant AO as attachOrganizationId
  participant RP as requirePermission
  participant ALS as ALS organizationContext
  participant PR as Prisma + middleware

  FE->>AC: fetch con getApiOptions(orgId?)
  AC->>AC: Bearer si hay sesión
  AC->>AC: X-Organization-Id solo si options.organizationId
  AC->>API: HTTP

  API->>AU: JWT → req.user
  AU->>AO: siguiente
  alt Header/query org explícito
    AO->>AO: assertOrganizationAccess
    AO->>ALS: continueWithOrganizationContext (orgId)
  else Sin header
    alt 2+ membresías
      AO->>FE: 400 ORG_HEADER_REQUIRED
    else 1 membresía o auto-org
      AO->>ALS: continueWithOrganizationContext (org resuelta)
    end
  end
  AO->>RP: siguiente (si ruta lo tiene)
  RP->>RP: RolePermission por role+resource (global)
  RP->>PR: query con ALS activo
  PR->>PR: Si modelo scoped y findMany → merge organizationId
  PR->>PR: Si findUnique en modelo scoped → sin merge (riesgo en handlers)
```

---

## 5. Puntos donde se pierde o debilita el aislamiento tenant

1. **Matriz `RolePermission`** — políticas compartidas entre todas las organizaciones.
2. **`RBAC_ENFORCE` desactivado** — `requirePermission` no limita por recurso.
3. **Operaciones Prisma `findUnique` / `update` / `delete` / `upsert`** en modelos scoped — sin inyección automática de org.
4. **Modelos no listados en middleware** — **`Payroll`**, pedidos, estimaciones, etc.: dependen de **validación manual** en servicios.
5. **Frontend `organizationId` = `orgs[0]`** — peticiones pueden ir a **otra org** que la seleccionada en UI si existe selector sin sincronizar estado.
6. **`runWithBypassOrganizationScope`** — lecturas/escrituras sin filtro de tenant si el código no es disciplinado.

---

## 6. Endpoints “inseguros” o de **alto riesgo contextual**

*(“Inseguro” = sin cadena completa de org scope esperada para datos tenant, o superficie global — no siempre bug, a veces diseño.)*

| Área | Ejemplo | Riesgo |
|------|---------|--------|
| **Sin `attachOrganizationId`** | **`POST /organizations`** (crear org), **`GET /organizations/me`** (lista orgs del usuario) | Por diseño; no hay org única aún. |
| **Solo `authenticateUser`** | **`DELETE /organizations/:id`** (validación debe estar en controlador), **`POST /feedback`**, **`POST /billing/webhook`** (firma Stripe), **`POST /demo-request`** (público con rate limit), **`GET /health`** | Depende de validación interna / naturaleza pública. |
| **Org global RBAC** | Cualquier ruta con **`requirePermission`** cuando **`RBAC_ENFORCE=true`** | Cambiar permisos en un rol afecta **todas** las orgs. |
| **Cliente sin header con multi-org** | Cualquier ruta con **`attachOrganizationId`** | **400** — no filtra datos ajenos, pero **bloquea** operación. |

La lista exacta de rutas sin `attachOrganizationId` está en los routers; destacados arriba los patrones más sensibles.

---

## Archivos citados

- `frontend/lib/apiClient.ts`, `frontend/lib/apiOptions.ts`
- `frontend/hooks/useUserRole.ts` (`AppAuthProvider`, `usePermissions`)
- `backend/src/core/auth/auth.middleware.ts`
- `backend/src/core/organizations/organization.middleware.ts`
- `backend/src/core/middleware/requirePermission.ts`
- `backend/src/core/db/prismaOrganizationMiddleware.ts`, `organizationContext.ts`

---

*Solo diagnóstico; sin remedios.*
