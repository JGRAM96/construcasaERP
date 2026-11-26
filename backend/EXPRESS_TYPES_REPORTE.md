# Reporte — Extensión de tipos Express Request

**Fecha:** 17 de marzo de 2026  
**Objetivo:** Corregir errores TS2339 donde Express Request no reconoce `user` y `organizationId`

---

## 1. Archivo creado/actualizado

### `backend/src/types/express.d.ts`

**Estado:** Actualizado (existía previamente con estructura distinta)

**Contenido:**

```typescript
/**
 * Extensión de tipos para Express Request
 * Permite acceder a req.user y req.organizationId después de los middlewares
 * de autenticación y organización.
 */

import type { UserPlan } from '@prisma/client';

declare global {
  namespace Express {
    interface UserPayload {
      id: string;
      email?: string;
      organizationId?: string;
    }

    interface Request {
      user?: UserPayload;
      organizationId?: string;
      userPlan?: UserPlan;
      role?: string;
    }
  }
}

export {};
```

**Propiedades en Request:**

| Propiedad | Tipo | Origen |
|-----------|------|--------|
| `user` | `UserPayload \| undefined` | `authenticateUser` (auth.middleware) |
| `organizationId` | `string \| undefined` | `attachOrganizationId` (organization.middleware) |
| `userPlan` | `UserPlan \| undefined` | `ensureUserPlan` / `planGuard` |
| `role` | `string \| undefined` | `attachOrganizationId` |

**UserPayload:** Estructura básica con `id` obligatorio y `email`, `organizationId` opcionales. Compatible con el tipo `User` de Supabase que asigna `auth.middleware`.

---

## 2. Cambios en tsconfig.json

**Estado:** No se requirieron cambios.

| Configuración | Valor actual | ¿Incluye express.d.ts? |
|---------------|--------------|-------------------------|
| `include` | `["src/**/*"]` | Sí — `src/types/express.d.ts` está dentro |
| `typeRoots` | No definido | No necesario |

Los archivos `.d.ts` dentro de `include` se cargan automáticamente. El `export {}` al final hace que el archivo sea un módulo y que `declare global` aplique la ampliación de tipos de forma global.

---

## 3. Verificación de errores TS2339

| Verificación | Resultado |
|--------------|-----------|
| `npx tsc --noEmit` | Exit code 0 — compila sin errores |
| Errores TS2339 (Property 'user' does not exist on type 'Request') | Resueltos |
| Errores TS2339 (Property 'organizationId' does not exist on type 'Request') | Resueltos |

---

## 4. Restricciones cumplidas

| Restricción | Cumplido |
|-------------|----------|
| No modificar lógica del controlador | Sí |
| No usar `any` para suprimir errores | Sí |
| Mantener tipado estricto | Sí (`strict: true` en tsconfig) |

---

## 5. Archivos que usan las propiedades extendidas

- `auth.middleware.ts` — asigna `req.user`
- `organization.middleware.ts` — asigna `req.organizationId`, `req.role`
- `ensureUserPlan.ts`, `planGuard.ts` — asignan `req.userPlan`
- Controladores en `modules/` — leen `req.user`, `req.organizationId`

Todos compilan correctamente con la nueva definición de tipos.
