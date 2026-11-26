# 04 — Sistema de autenticación

## Supabase

- **Backend:** `backend/src/core/supabase/client.ts` — cliente servidor para `supabase.auth.getUser(token)`.
- **Frontend:** `@supabase/supabase-js` + `@supabase/ssr` — sesión en `apiClient` (`getSession` → `Authorization: Bearer`).

## Inyección de `req.user`

- Middleware `authenticateUser` (`core/auth/auth.middleware.ts`):
  - Requiere header `Authorization: Bearer <token>`.
  - Llama `supabase.auth.getUser(token)`.
  - Asigna `req.user = data.user` (objeto Supabase User con `id`, `email`, etc.).
- **Tipos:** `backend/src/types/express.d.ts` extiende `UserPayload` con `id` y opcional `email`.

**Nota:** `req.user` no es una fila Prisma; el `id` debe coincidir con `User.id` en BD si existe.

## Usuarios en BD propia

- Tabla `User` (`id`, `email` unique, `name`).
- `organization.middleware.ts` — si no existe `User` con `id` = auth id, **crea** el usuario en transacción al crear la primera organización por defecto.
- Email de respaldo: si Supabase no trae email, usa `sync-${authUserId}@users.internal`.

## Problemas potenciales

1. **Sync de usuario:** Si el flujo crea recursos que asumen `User` en BD antes de `attachOrganizationId`, puede haber race; el primer acceso con 0 orgs ejecuta `ensureDefaultOrganizationForUser` que crea `User` si falta.

2. **Email mismatch:** Si el email en Supabase cambia y `User.email` queda desactualizado, reportes que unen por email pueden divergir. `UserFeedback` guarda `userEmail` opcional desde el token en el momento del POST.

3. **Múltiples organizaciones:** Sin `X-Organization-Id`, si el usuario tiene **más de una** membresía, el API responde **400** `ORG_HEADER_REQUIRED`. El frontend debe enviar siempre el org activo (`frontend/lib/apiClient.ts` → header `X-Organization-Id`).

4. **Rutas públicas:** `/demo-request` y `/billing/webhook` no usan `authenticateUser` (webhook usa firma Stripe).
