# Resumen técnico del error de migración — Multi-Organización

**Proyecto:** TUVIA (d-gen-cont)  
**Contexto:** Implementación de sistema multi-organización  
**Fecha:** Marzo 2026

---

## 1. Error producido

```
Error: P4002

The schema of the introspected database was inconsistent: 
Cross schema references are only allowed when the target schema 
is listed in the schemas property of your datasource. 

`public.user_plans` points to `auth.users` in constraint `fk_user`. 
Please add `auth` to your `schemas` property and run this command again.
```

**Comando que falló:**
- `npx prisma migrate dev`
- `npx prisma db push`

**Salida:** exit code 1

---

## 2. Causa raíz

En Supabase hay dos esquemas de PostgreSQL:
- **`public`**: tablas de la app (`user_plans`, `contracts`, `User`, etc.)
- **`auth`**: tablas de Auth (`auth.users`, etc.)

La tabla `public.user_plans` tiene una FK (`fk_user` o equivalente) que referencia `auth.users` en lugar de `public.User`.

Prisma, al introspectar la base de datos, detecta esa referencia entre esquemas y exige que esos esquemas estén declarados en el datasource.

---

## 3. Estado actual del esquema Prisma

En `prisma/schema.prisma`:

- **User** tiene relación con `UserPlan`, `Organization`, `OrganizationUser`.
- **Organization** y **OrganizationUser** están definidos y referencian a `User`.
- **Datasource**:
  - No se declara `schemas`.
  - No se usa `previewFeatures = ["multiSchema"]` (requerido para referencias entre esquemas).

---

## 4. Qué sí funciona

- `prisma generate` ejecuta sin errores.
- El cliente Prisma se genera bien.
- El build de TypeScript (`npm run build`) debería compilar si no hay errores en el código.

---

## 5. Opciones de solución

### Opción A: Multi-schema en Prisma

1. Añadir en `schema.prisma`:

```prisma
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["multiSchema"]
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
  schemas   = ["public", "auth"]
}
```

2. Asignar esquema a cada modelo, por ejemplo:

```prisma
model User {
  // ...
  @@schema("public")
}
```

3. Si `user_plans` en BD apunta a `auth.users`, habría que:
   - Crear un modelo Prisma que represente `auth.users` y usarlo en la relación, o
   - Cambiar la FK en BD para que `user_plans` apunte a `public.User` en lugar de `auth.users`.

---

### Opción B: Migración SQL manual

1. Generar el SQL de las tablas nuevas sin usar `prisma migrate`:

```sql
-- Ejecutar en Supabase SQL Editor
CREATE TABLE "organizations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "plan_type" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "organization_users" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_users_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "organization_users_organization_id_user_id_key" 
  ON "organization_users"("organization_id", "user_id");

ALTER TABLE "organizations" ADD CONSTRAINT "organizations_owner_id_fkey" 
  FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "organization_users" ADD CONSTRAINT "organization_users_organization_id_fkey" 
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "organization_users" ADD CONSTRAINT "organization_users_user_id_fkey" 
  FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```

2. Ejecutar este script en el SQL Editor de Supabase.  
3. Mantener el esquema Prisma sin `schemas` ni `multiSchema` si el resto de tablas no tiene referencias a `auth`.

**Nota:** Si en tu BD la tabla de usuarios es `auth.users` y no `public.User`, habría que ajustar las FKs (apuntar a `auth.users` en lugar de `"User"`).

---

### Opción C: Revisar la FK actual de `user_plans`

Comprobar en Supabase a qué tabla apunta realmente `user_plans`:

```sql
SELECT
    tc.constraint_name,
    tc.table_schema,
    tc.table_name,
    kcu.column_name,
    ccu.table_schema AS foreign_schema,
    ccu.table_name AS foreign_table,
    ccu.column_name AS foreign_column
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu 
  ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage ccu 
  ON ccu.constraint_name = tc.constraint_name
WHERE tc.table_name = 'user_plans' AND tc.constraint_type = 'FOREIGN KEY';
```

Si `foreign_table` es `users` y `foreign_schema` es `auth`, entonces la FK está apuntando a `auth.users`, y habrá que:
- usar multi-schema en Prisma, o
- cambiar la FK en la BD para que apunte a `public.User` (si existe y es la fuente de verdad en tu app).

---

## 6. Prompt sugerido para ChatGPT

```
Tengo un proyecto Node.js con Prisma y Supabase. Al ejecutar 
`prisma migrate dev` o `prisma db push` obtengo:

Error P4002: "public.user_plans points to auth.users in constraint 
fk_user. Please add auth to your schemas property."

Mi prisma/schema.prisma usa un datasource PostgreSQL con 
DATABASE_URL y DIRECT_URL. No tengo definido "schemas" ni 
"multiSchema".

Preguntas:
1. ¿Cómo configuro correctamente Prisma para manejar referencias 
   entre los esquemas public y auth en Supabase?
2. ¿Es mejor que user_plans referencie public.User o auth.users?
3. Dame los cambios exactos en schema.prisma para que migrate/push 
   funcione sin romper las migraciones existentes.
```

---

## 7. Archivos relacionados

| Archivo | Estado |
|---------|--------|
| `prisma/schema.prisma` | Modelos `Organization` y `OrganizationUser` añadidos |
| `src/modules/organizations/*` | Módulo creado (service, controller, routes) |
| `src/core/organizations/organization.middleware.ts` | Middleware creado |
| `src/app.ts` | Rutas `/organizations` registradas |
| Migración Prisma | No aplicada (bloqueada por el error) |

---

*Documento para diagnóstico y resolución con ayuda de ChatGPT u otra documentación.*
