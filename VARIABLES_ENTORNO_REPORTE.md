# Reporte de Variables de Entorno — TUVIA

**Fecha:** 17 de marzo de 2026  
**Proyecto:** TUVIA (CRM de obra)

---

## 1. Backend — `backend/.env`

### Estado del archivo

| Ítem | Estado |
|------|--------|
| Archivo existe | ❌ **No existe** |
| Ubicación esperada | `backend/.env` |

### Variables requeridas

| Variable | Requerida | En .env.example | Uso |
|----------|-----------|-----------------|-----|
| `DATABASE_URL` | Sí | ✅ | Pooler (6543), runtime |
| `DIRECT_DATABASE_URL` | Sí | ✅ | Direct (5432), migraciones |
| `SUPABASE_URL` | Sí | ✅ | Auth, Storage |
| `SUPABASE_SERVICE_ROLE_KEY` | Sí | ✅ | Validación JWT |
| `PORT` | Sí | ✅ | Puerto del servidor |
| `NODE_ENV` | Sí | ✅ | development/production |

### Variables opcionales (en .env.example)

| Variable | Uso |
|----------|-----|
| `OPENAI_API_KEY` | Mejora de redacción |
| `OPENWEATHER_API_KEY` | Servicio de clima |
| `TEMPLATES_DIR` | Ruta de plantillas PDF |
| `USE_PLAYWRIGHT` | Alternativa a Puppeteer |
| `RBAC_ENFORCE` | Forzar RBAC |
| `RBAC_LOG_ONLY` | Solo log de RBAC |
| `DATA_DIR` | Directorio de datos para seeds |

---

## 2. Validación DATABASE_URL vs DIRECT_DATABASE_URL

### Configuración correcta (sin inversión)

| Variable | Puerto | Parámetro | Uso |
|----------|--------|-----------|-----|
| `DATABASE_URL` | **6543** | `pgbouncer=true` | Runtime (consultas) |
| `DIRECT_DATABASE_URL` | **5432** | — | Migraciones (schema changes) |

### Estado en `backend/.env.example`

| Variable | Valor de ejemplo | Puerto | ¿Correcto? |
|----------|------------------|--------|------------|
| `DATABASE_URL` | `...@host:6543/postgres?pgbouncer=true` | 6543 | ✅ |
| `DIRECT_DATABASE_URL` | `...@host:5432/postgres` | 5432 | ✅ |

**Conclusión:** No hay inversión. Las URLs están correctamente asignadas.

---

## 3. Frontend — `frontend/.env.local`

### Estado del archivo

| Ítem | Estado |
|------|--------|
| Archivo existe | ❌ **No existe** |
| Ubicación esperada | `frontend/.env.local` |

### Variables requeridas

| Variable | Requerida | En .env.local.example | Uso |
|----------|-----------|------------------------|-----|
| `NEXT_PUBLIC_SUPABASE_URL` | Sí | ✅ | Cliente Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sí | ✅ | Auth, Storage (cliente) |
| `NEXT_PUBLIC_API_URL` | Sí | ✅ | URL del backend API |

### Variables opcionales

| Variable | Uso |
|----------|-----|
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Autocompletado de direcciones |

### Valores sugeridos para desarrollo local

- `NEXT_PUBLIC_API_URL=http://localhost:3000`

---

## 4. Archivos .env.example actualizados

### backend/.env.example

| Variable | Estado |
|----------|--------|
| Estructura completa | ✅ |
| Sin valores sensibles | ✅ (placeholders) |
| `NODE_ENV` incluido | ✅ |

**Contenido actualizado:** Se añadió `NODE_ENV=development` para desarrollo local.

### frontend/.env.local.example

| Variable | Estado |
|----------|--------|
| Estructura completa | ✅ |
| Sin valores sensibles | ✅ (vacíos) |
| Comentarios de uso | ✅ |

---

## 5. Prisma Schema

### Configuración actual

```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_DATABASE_URL")
}
```

| Campo | Variable | Uso |
|-------|----------|-----|
| `url` | `DATABASE_URL` | Runtime (pooler) |
| `directUrl` | `DIRECT_DATABASE_URL` | Migraciones (direct) |

**Estado:** ✅ Correcto. Prisma usa `directUrl` automáticamente para `migrate`.

---

## 6. Reporte final

### ❌ Errores críticos

| Error | Impacto |
|-------|---------|
| `backend/.env` no existe | Backend no arranca; Prisma no conecta |
| `frontend/.env.local` no existe | Frontend no conecta a Supabase ni API |

### ⚠️ Advertencias

| Advertencia | Acción |
|-------------|--------|
| Archivos .env deben crearse manualmente | Copiar desde .env.example y rellenar con credenciales reales |
| `.env` y `.env.local` están en .gitignore | Correcto — no deben versionarse |

### ✅ Configuración correcta

| Ítem | Estado |
|------|--------|
| `backend/.env.example` — estructura | ✅ Completa |
| `backend/.env.example` — DATABASE_URL (6543, pgbouncer) | ✅ Correcto |
| `backend/.env.example` — DIRECT_DATABASE_URL (5432) | ✅ Correcto |
| `backend/.env.example` — NODE_ENV | ✅ Incluido |
| `frontend/.env.local.example` — estructura | ✅ Completa |
| Prisma schema — url / directUrl | ✅ Correcto |
| Sin inversión de URLs | ✅ Verificado |

---

## Pasos para el desarrollador

1. **Crear backend/.env:**
   ```powershell
   Copy-Item "backend\.env.example" "backend\.env"
   ```
   Editar y reemplazar placeholders con credenciales reales de Supabase.

2. **Crear frontend/.env.local:**
   ```powershell
   Copy-Item "frontend\.env.local.example" "frontend\.env.local"
   ```
   Editar y agregar `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL`.

3. **No inventar credenciales.** Obtenerlas desde:
   - Supabase Dashboard → Settings → API
   - Supabase Dashboard → Settings → Database
