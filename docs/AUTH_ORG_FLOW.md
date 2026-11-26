# Flujo de autenticación y organización

Basado en `backend/src/core/auth/auth.middleware.ts`, `backend/src/core/organizations/organization.middleware.ts`, Prisma (`User`, `Organization`, `OrganizationUser`).

## Login (vista backend)

1. El cliente envía JWT de Supabase en **`Authorization`**.
2. **`authenticateUser`** valida el token con el cliente Supabase (**service role** en servidor) y rellena **`req.user`** (id, email, etc. según Supabase).
3. No se escribe en Prisma en este paso.

## Auto-creación de usuario en tabla `User`

Cuando el usuario **no tiene** membresía en ninguna organización y el middleware debe crear una org nueva:

- Dentro de **`runWithBypassOrganizationScope`** + **`prisma.$transaction`**:
  - **`tx.user.findUnique({ where: { id: userId } })`**
  - Si no existe: **`tx.user.create`** con `id` = UUID de Supabase, `email` = email del JWT o placeholder **`sync-<userId>@users.internal`** (porque `email` es obligatorio y `@unique` en schema), `name: null`.

Así **`Organization.ownerId`** y **`OrganizationUser.userId`** apuntan siempre a una fila **`User`** existente → evita errores de FK.

## Auto-creación de organización (middleware)

Archivo: **`backend/src/core/organizations/organization.middleware.ts`** — función **`attachOrganizationId`**.

1. Sin **`X-Organization-Id`** / `organizationId` query:
   - **`findFirst`** de **`OrganizationUser`** por `userId` (con bypass).
2. Si no hay membresía:
   - Transacción: asegurar **`User`** → **`findFirst`** otra vez membresía (anti-carrera) → si sigue vacío, **`tx.organization.create`** con:
     - `name`: `Empresa de ${userEmail}` (email truncado o placeholder)
     - `planType`: `'BASIC'`
     - `ownerId`: `dbUser.id`
     - relación anidada **`users.create`** (`OrganizationUser`, rol `owner`)
3. Con **`orgId`** resuelto: **`findFirst`** membresía para `(organizationId, userId)`; si no coincide → **403**.
4. Asigna **`req.organizationId`**, **`req.role`** y llama **`continueWithOrganizationContextForRequest(orgId, res, next)`** (no usar solo `runWithOrganizationContext` para el ciclo Express completo).

## Modelo de datos (relación)

```
User 1 ──< OrganizationUser >── N Organization
User 1 ──< Organization (ownerId)
```

- **`OrganizationUser`**: membresía y **`role`** (`owner`, `member`, …).
- **`Organization.ownerId`**: dueño de la org (FK a **`User.id`**).

## Problemas que este diseño mitiga

| Tema | Enfoque en código |
|------|-------------------|
| **FK `ownerId`** | Crear **`User`** en la misma transacción antes de **`organization.create`**. |
| **Carreras** | Segundo **`findFirst`** de membresía dentro del `tx` antes de crear org; devolver membresía existente si aparece. |
| **`bypassOrganizationScope`** | Consultas/escrituras que no deben filtrarse por tenant (usuario sin contexto org aún) usan **`runWithBypassOrganizationScope`**. |
| **ALS** | Tras validar, **`continueWithOrganizationContextForRequest`** mantiene org activa para Prisma middleware en el resto de la request. |

## Estado actual (resumen)

- Un usuario autenticado sin org termina con **una org BASIC** y rol **owner** en la primera request que pase por **`attachOrganizationId`** sin header de org.
- **`POST /organizations`** (`createOrganization` en servicio) sigue siendo camino explícito para crear más orgs, sujeto a **`maxOwnedOrganizations`** del plan.
