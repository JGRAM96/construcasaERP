# Tuvia - Estructura del Backend

## 1. Stack

- **Runtime**: Node.js
- **Framework**: Express
- **ORM**: Prisma 5.22
- **Base de datos**: PostgreSQL (Supabase)
- **Auth**: Supabase Auth (JWT, service role)
- **PDF**: Puppeteer / Playwright
- **IA**: OpenAI (opcional, mejora de redacción)

---

## 2. Estructura de carpetas

```
backend/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── importMaterials.ts
├── src/
│   ├── app.ts                 # Punto de entrada, montaje de rutas
│   ├── core/
│   │   ├── auth/
│   │   │   └── auth.middleware.ts
│   │   ├── db/
│   │   │   └── prisma.ts
│   │   ├── supabase/
│   │   │   └── client.ts
│   │   ├── organizations/
│   │   │   └── organization.middleware.ts
│   │   ├── middleware/
│   │   │   └── requirePermission.ts
│   │   └── plans/
│   │       ├── ensureUserPlan.ts
│   │       ├── planGuard.ts
│   │       └── plan.service.ts
│   ├── modules/
│   │   ├── contracts/
│   │   ├── quick-contract/
│   │   ├── legal/
│   │   ├── user/
│   │   ├── organizations/
│   │   ├── organization/users/
│   │   ├── permissions/
│   │   ├── materials/
│   │   └── construction/
│   │       ├── projects/
│   │       ├── workers/
│   │       ├── material-orders/
│   │       ├── attendance/
│   │       ├── payroll/
│   │       ├── reports/
│   │       ├── estimations/
│   │       └── resident/
│   ├── system/
│   │   ├── bootstrapSystem.ts
│   │   └── seeds/
│   ├── bootstrap/
│   │   └── checkSchema.ts
│   ├── types/
│   │   └── express.d.ts
│   └── scripts/
│       └── seedRolePermissions.ts
└── package.json
```

---

## 3. Punto de entrada (app.ts)

1. Carga `dotenv`
2. Configura CORS (localhost:3000, 3001, tuvia.onrender.com)
3. `express.json()`
4. Monta rutas (ver API_ENDPOINTS.md)
5. Global error handler (500 + message)
6. `bootstrapSystem()` al iniciar
7. Escucha en `0.0.0.0:PORT`

---

## 4. Core

### Auth (`core/auth/auth.middleware.ts`)

- `authenticateUser`: valida `Authorization: Bearer <token>` con `supabase.auth.getUser(token)`
- Asigna `req.user` (Supabase User)
- 401 si token inválido o ausente

### Organización (`core/organizations/organization.middleware.ts`)

- `attachOrganizationId`: obtiene org de header/query o primera del usuario
- Verifica membresía en `OrganizationUser`
- Asigna `req.organizationId`, `req.role`

### RBAC (`core/middleware/requirePermission.ts`)

- `requirePermission(resource, action)`: factory de middleware
- Consulta `RolePermission`; admin bypass; 403 si no permitido

### Planes (`core/plans/`)

- `ensureUserPlan`: crea UserPlan FREE si no existe
- `planGuardContracts`: valida categoría de contrato (QUICK, OBRA, ADVANCED) según plan
- `planGuardQuickContract`: límite FREE (3 contratos/mes)

---

## 5. Módulos por dominio

| Módulo | Rutas | Controller | Service |
|--------|-------|------------|---------|
| contracts | contract.routes | contract.controller | - |
| quick-contract | quickContract.routes | quickContract.controller | - |
| legal | legal.routes | legal.controller | - |
| user | user.routes | user.controller | - |
| organizations | organizations.routes | organizations.controller | organizations.service |
| organization/users | organization.users.routes | organization.users.controller | - |
| permissions | permissions.routes | permissions.controller | permissions.service |
| materials | materials.routes | materials.controller | - |
| projects | projects.routes | projects.controller | - |
| workers | workers.routes | workers.controller | workers.service |
| material-orders | orders.routes | orders.controller | orders.service |
| attendance | attendance.routes | attendance.controller | attendance.service |
| payroll | payroll.routes | payroll.controller | payroll.service |
| reports | reports.routes | reports.controller | - |
| estimations | estimations.routes | estimations.controller | - |
| resident | resident.routes | resident.controller | - |

---

## 6. Bootstrap

### bootstrapSystem.ts

1. `checkDatabaseSchema()` — verifica tablas y enum WorkerDocumentType
2. `repairSchema()` — añade `created_at` si falta en tablas críticas
3. Si `clauses` vacía: ejecuta `seedSystem` (importSystemData)

### checkSchema.ts

- Verifica existencia de: worker_documents, material_order_items, material_purchases
- Verifica enum WorkerDocumentType
- Solo log de errores, no crea objetos

---

## 7. Scripts

| Script | Comando | Descripción |
|--------|---------|-------------|
| dev | `npm run dev` | ts-node src/app.ts |
| build | `npm run build` | prisma generate + tsc + puppeteer browsers install chrome |
| start | `npm run start` | node dist/app.js |
| seed:system | `npm run seed:system` | Importa datos del sistema |
| import:materials | `npm run import:materials` | Importa catálogo de materiales |
| seedRolePermissions | `npx ts-node src/scripts/seedRolePermissions.ts` | Seed RBAC |

---

## 8. Tipos Express (express.d.ts)

Extensiones típicas:

- `req.user` — Supabase User
- `req.organizationId` — string
- `req.role` — string
- `req.userPlan` — UserPlan (en plan guards)
