# Tuvia - Pipeline de Despliegue

## 1. Resumen

El proyecto Tuvia se despliega en **Render** como dos servicios separados:

- **Frontend**: https://tuvia.onrender.com
- **Backend (API)**: https://tuvia-api.onrender.com

No hay archivos de configuración de despliegue en el repositorio (Dockerfile, render.yaml, .github/workflows). El despliegue se realiza mediante la configuración manual en el dashboard de Render o scripts externos.

---

## 2. Backend

### 2.1 Build

```bash
cd backend
npm install
npm run build
```

**Build script** (`package.json`):

```
prisma generate && tsc && npx puppeteer browsers install chrome
```

- Genera cliente Prisma
- Compila TypeScript a `dist/`
- Instala Chromium para Puppeteer (generación de PDF)

### 2.2 Start

```bash
node dist/app.js
```

### 2.3 Variables de entorno (producción)

| Variable | Requerido | Descripción |
|----------|-----------|-------------|
| `DATABASE_URL` | Sí | PostgreSQL (pooler Supabase, pgbouncer) |
| `DIRECT_DATABASE_URL` | Sí | PostgreSQL directo (migraciones) |
| `SUPABASE_URL` | Sí | URL del proyecto Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Sí | Service role para validar JWT |
| `PORT` | No | Default 10000 |
| `OPENAI_API_KEY` | No | Mejora de redacción |
| `RBAC_ENFORCE` | No | `true` para activar RBAC |
| `RBAC_LOG_ONLY` | No | `true` para solo log |

### 2.4 Migraciones

Ejecutar antes del primer deploy o en un job de migración:

```bash
cd backend
npx prisma migrate deploy
```

O con `DIRECT_DATABASE_URL`:

```bash
DATABASE_URL=$DIRECT_DATABASE_URL npx prisma migrate deploy
```

### 2.5 Seed (opcional)

```bash
npm run seed:system
npx ts-node src/scripts/seedRolePermissions.ts
```

---

## 3. Frontend

### 3.1 Build

```bash
cd frontend
npm install
npm run build
```

**Build script**: `next build`

### 3.2 Start

```bash
npm run start
```

### 3.3 Variables de entorno (producción)

| Variable | Requerido | Descripción |
|----------|-----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Sí | URL Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sí | Anon key |
| `NEXT_PUBLIC_API_URL` | Sí | https://tuvia-api.onrender.com |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | No | Google Maps (autocompletado) |

---

## 4. CORS

El backend permite orígenes:

- `http://localhost:3000`
- `http://localhost:3001`
- `https://tuvia.onrender.com`

Definidos en `backend/src/app.ts`. Añadir nuevos orígenes si se usan otros dominios.

---

## 5. Supabase

- **Auth**: Usuarios y sesiones
- **PostgreSQL**: Base de datos principal
- **Storage**: Bucket `contracts` para PDFs (si se usa)

Configurar en el proyecto Supabase:

- URL y anon key para el frontend
- Service role key para el backend (validación JWT)
- Connection string para PostgreSQL (pooler y directo)

---

## 6. Flujo recomendado para nuevo deploy

1. **Backend**
   - `cd backend && npm install && npx prisma migrate deploy && npm run build`
   - Configurar variables de entorno en Render
   - Deploy del servicio

2. **Frontend**
   - `cd frontend && npm install && npm run build`
   - Configurar `NEXT_PUBLIC_API_URL` = URL del backend
   - Deploy del servicio

3. **Verificación**
   - `GET https://tuvia-api.onrender.com/health`
   - Login en https://tuvia.onrender.com

---

## 7. Consideraciones

- **Puppeteer/Chromium**: En Render puede requerir buildpack o imagen con dependencias de Chromium.
- **Cold start**: Servicios gratuitos de Render pueden hibernar; el primer request puede ser lento.
- **Offline queue**: El frontend encola peticiones cuando no hay red; la sincronización depende de que el usuario vuelva a tener conexión.
