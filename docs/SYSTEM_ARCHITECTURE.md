# Tuvia - Arquitectura del Sistema

## 1. Visión general

Tuvia (Constructor de Contratos de Obra México) es una aplicación web full-stack para gestión de contratos de construcción y CRM de obra. Combina:

- **Generación de contratos** (PDF) con cláusulas dinámicas
- **CRM de construcción**: proyectos, trabajadores, pedidos de material, asistencia, nómina
- **Multi-organización** con RBAC (roles: admin, residente, compras)
- **Planes SaaS** (FREE, PLUS, PREMIUM) para contratos

---

## 2. Stack tecnológico

| Capa | Tecnología |
|------|------------|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS |
| Backend | Express, TypeScript, Prisma 5.22 |
| Base de datos | PostgreSQL (Supabase) |
| Auth | Supabase Auth (JWT) |
| Storage | Supabase Storage (bucket `contracts`) |
| PDF | Puppeteer / Playwright |
| PWA | @ducanh2912/next-pwa |
| Mapas | Google Maps API, Leaflet, react-leaflet |

---

## 3. Estructura del monorepo

```
gen-cont/
├── backend/          # API Express
│   ├── prisma/       # Schema, migraciones
│   └── src/
│       ├── app.ts    # Punto de entrada, montaje de rutas
│       ├── core/     # Auth, DB, middlewares
│       ├── modules/  # Lógica por dominio
│       ├── system/   # Bootstrap, seeds
│       └── bootstrap/
├── frontend/         # Next.js
│   ├── app/          # App Router
│   ├── components/
│   └── lib/
└── docs/
```

---

## 4. Flujo de datos

### 4.1 Autenticación

```
Usuario → Supabase Auth (login/register)
    → JWT en sesión
    → Frontend: apiClient adjunta Authorization: Bearer <token>
    → Backend: authenticateUser valida JWT con supabase.auth.getUser(token)
    → req.user = Supabase User
```

### 4.2 Organización y RBAC

```
Frontend: X-Organization-Id (header) o primera org del usuario
    → Backend: attachOrganizationId
        - Lee header/query organizationId
        - Si no hay: primera OrganizationUser del usuario
        - Verifica membresía en OrganizationUser
        - req.organizationId, req.role
    → requirePermission(resource, action) consulta RolePermission
        - Admin: bypass
        - Otros: verifica canView/canCreate/canEdit/canDelete/canApprove
```

### 4.3 Peticiones API típicas

```
Frontend (apiClient)
    → GET/POST/PATCH/DELETE con Authorization + X-Organization-Id
    → Si offline: enqueue POST/PUT/PATCH en offlineQueue
Backend
    → authenticateUser → attachOrganizationId [→ requirePermission]
    → Controller → Service → Prisma
    → JSON response
```

---

## 5. Módulos principales

| Módulo | Responsabilidad |
|--------|-----------------|
| **contracts** | Generar/listar contratos PDF, preview |
| **quick-contract** | Contrato rápido (formulario guiado) |
| **legal** | Cláusulas, variables, opciones por tipo |
| **organizations** | Crear org, listar mis organizaciones |
| **organization/users** | Usuarios de org, roles, invitaciones |
| **permissions** | RBAC: listar/actualizar RolePermission |
| **projects** | CRUD proyectos de obra |
| **workers** | CRUD trabajadores, asignación a proyectos, documentos |
| **material-orders** | Pedidos de material, estados, facturas |
| **attendance** | Asistencia por proyecto |
| **payroll** | Nómina por proyecto |
| **reports** | Resumen financiero |
| **estimations** | Estimaciones de proyecto |
| **resident** | Dashboard residente (resumen por proyecto) |
| **materials** | Catálogo de materiales (búsqueda) |
| **user** | Plan del usuario |

---

## 6. Despliegue

- **Frontend**: `https://tuvia.onrender.com`
- **Backend**: `https://tuvia-api.onrender.com`
- **CORS**: Orígenes permitidos en `app.ts`: localhost:3000, localhost:3001, tuvia.onrender.com
- No hay Dockerfile ni render.yaml en el repo; despliegue manual o configurado en Render.

---

## 7. Variables de entorno

### Backend

| Variable | Descripción |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL (pooler, pgbouncer) |
| `DIRECT_DATABASE_URL` | PostgreSQL directo (migraciones) |
| `SUPABASE_URL` | URL del proyecto Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role para validar JWT |
| `OPENAI_API_KEY` | Opcional, mejora de redacción |
| `PORT` | Puerto del servidor (default 10000) |
| `RBAC_ENFORCE` | `true` para activar RBAC |
| `RBAC_LOG_ONLY` | `true` para solo log, no denegar |

### Frontend

| Variable | Descripción |
|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `NEXT_PUBLIC_API_URL` | URL del backend |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Google Maps API |
