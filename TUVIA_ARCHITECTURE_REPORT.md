# TUVIA — Technical Architecture Report

**Sistema:** SaaS de Generación de Contratos de Obra y Laborales (México)  
**Proyecto:** d-gen-cont / TUVIA  
**Fecha del informe:** Marzo 2026  
**Objetivo:** Auditoría técnica previa a refactor arquitectónico modular

---

## 1️⃣ PROJECT STRUCTURE

### Backend (`backend/`)

```
backend/
├── prisma/
│   ├── schema.prisma          # Modelos de datos, datasource, enum PlanType
│   ├── seed.ts                # Seed principal
│   ├── seedClauses.ts         # Carga cláusulas
│   ├── seedTemplates.ts       # Carga plantillas
│   └── migrations/            # Historial de migraciones SQL
├── scripts/
│   ├── importLegalData.ts     # Import CSV → cláusulas/arquetipos
│   ├── importLaborContracts.ts
│   └── importQuickContract.ts
├── src/
│   ├── app.ts                 # Entry point Express, CORS, rutas, error handler
│   ├── controllers/           # Lógica HTTP
│   │   ├── contract.controller.ts
│   │   ├── quickContract.controller.ts
│   │   ├── legal.controller.ts
│   │   └── user.controller.ts
│   ├── routes/                # Definición de endpoints
│   │   ├── contract.routes.ts
│   │   ├── quickContract.routes.ts
│   │   ├── legal.routes.ts
│   │   └── user.routes.ts
│   ├── services/              # Lógica de negocio
│   │   ├── contractAssembler.service.ts
│   │   ├── legalEngine.service.ts
│   │   ├── template.service.ts
│   │   ├── clause.service.ts
│   │   ├── quickContract.service.ts
│   │   ├── pdf.service.ts
│   │   ├── pdfPlaywright.service.ts
│   │   └── ai.service.ts
│   ├── middleware/
│   │   ├── auth.middleware.ts
│   │   ├── ensureUserPlan.ts
│   │   └── planGuard.ts
│   ├── lib/
│   │   └── prisma.ts          # Singleton PrismaClient
│   ├── types/
│   │   ├── express.d.ts       # Extensión req.user, req.userPlan
│   │   └── contractCategory.ts
│   └── templates/
│       └── contractTemplate.html
├── .env.example
├── package.json
├── tsconfig.json
└── PUPPETEER_DIAGNOSIS.md
```

| Carpeta | Propósito |
|---------|-----------|
| `prisma/` | Esquema de datos, migraciones y seeds. PostgreSQL vía Supabase. |
| `scripts/` | Importación de datos desde CSVs (cláusulas, plantillas). |
| `src/controllers/` | Manejo de requests HTTP, validación, llamadas a servicios. |
| `src/routes/` | Definición de rutas y cadena de middlewares. |
| `src/services/` | Reglas de negocio, ensamblado de contratos, PDF. |
| `src/middleware/` | Auth, planes, guards de permisos. |
| `src/lib/` | Inicialización de Prisma. |
| `src/types/` | Tipos TS y extensiones de Express. |
| `src/templates/` | Plantilla HTML para PDFs. |

---

### Frontend (`frontend/`)

```
frontend/
├── app/
│   ├── layout.tsx             # Layout raíz
│   ├── page.tsx               # Landing pública
│   ├── globals.css
│   ├── login/
│   │   └── page.tsx
│   ├── register/
│   │   └── page.tsx
│   └── (app)/                 # Rutas protegidas (auth)
│       ├── layout.tsx         # Sidebar, Topbar, redirect si no auth
│       ├── dashboard/
│       │   └── page.tsx
│       ├── quick-contract/
│       │   └── page.tsx
│       ├── contract-builder/
│       │   └── page.tsx
│       ├── contracts/
│       │   └── page.tsx
│       └── config/
│           └── page.tsx
├── components/
│   └── ui/
│       ├── CardContainer.tsx
│       ├── ContractCard.tsx
│       ├── FormField.tsx
│       ├── Logo.tsx
│       ├── PrimaryButton.tsx
│       ├── SecondaryButton.tsx
│       ├── SectionContainer.tsx
│       ├── Sidebar.tsx
│       ├── StatCard.tsx
│       ├── Topbar.tsx
│       └── WizardStep.tsx
├── hooks/
│   ├── useUser.ts
│   └── useUserPlan.ts
├── lib/
│   ├── api.ts                 # apiFetch (Bearer token)
│   ├── supabaseClient.ts      # createBrowserClient
│   └── utils.ts
├── .env.local.example
├── next.config.ts
├── package.json
├── tailwind.config.ts
└── tsconfig.json
```

| Carpeta | Propósito |
|---------|-----------|
| `app/` | Rutas Next.js (App Router), páginas y layouts. |
| `app/(app)/` | Grupo de rutas protegidas con layout común (Sidebar + Topbar). |
| `components/ui/` | Componentes reutilizables de la UI. |
| `hooks/` | useUser (auth), useUserPlan (plan del usuario). |
| `lib/` | Cliente API, Supabase, utilidades. |

---

## 2️⃣ BACKEND ARCHITECTURE

### Flujo de datos

```
Request
  → Express (cors, express.json)
  → Route (Router)
  → Middleware chain (auth → ensureUserPlan → planGuard)
  → Controller
  → Service(s)
  → Prisma (PostgreSQL)
  → Response
```

### Relaciones entre capas

| Capa | Depende de |
|------|------------|
| **Routes** | Controllers, middleware |
| **Controllers** | Services, Prisma |
| **Services** | Prisma, otros servicios |
| **Middleware** | Prisma (planGuard, ensureUserPlan), Supabase (auth) |

### Diagrama de flujo

```
routes/contract.routes.ts
  → authenticateUser (auth.middleware)
  → ensureUserPlan (ensureUserPlan)
  → planGuardContracts (planGuard) [solo preview/generate]
  → contract.controller (generateContract, previewContract, listContracts)
      → contractAssembler.service
      → template.service
      → legalEngine.service (indirecto vía /legal)
      → pdf.service
      → prisma
```

---

## 3️⃣ ROUTE MAP

| Method | Path | Middlewares | Controller |
|--------|------|-------------|------------|
| GET | `/health` | (ninguno) | (inline) |
| GET | `/contracts` | authenticateUser, ensureUserPlan | listContracts |
| POST | `/contracts/preview` | authenticateUser, ensureUserPlan, planGuardContracts | previewContract |
| POST | `/contracts/generate` | authenticateUser, ensureUserPlan, planGuardContracts | generateContract |
| GET | `/quick-contract/form` | (ninguno) | getQuickContractForm |
| POST | `/quick-contract/preview` | authenticateUser, ensureUserPlan, planGuardQuickContract | previewQuickContract |
| POST | `/quick-contract/generate` | authenticateUser, ensureUserPlan, planGuardQuickContract | generateQuickContract |
| GET | `/legal/options` | authenticateUser, ensureUserPlan, planGuardContracts | getLegalOptions |
| GET | `/legal/variables` | (ninguno) | getLegalVariables |
| GET | `/user/plan` | authenticateUser, ensureUserPlan | getUserPlan |

---

## 4️⃣ MIDDLEWARE ANALYSIS

### authenticateUser (`auth.middleware.ts`)

- **Propósito:** Validar JWT con Supabase Auth.
- **Entrada:** `Authorization: Bearer <token>`
- **Lógica:** `supabase.auth.getUser(token)` con SERVICE_ROLE_KEY.
- **Salida:** `req.user = data.user` o 401.
- **Usado en:** Todas las rutas autenticadas.

### ensureUserPlan (`ensureUserPlan.ts`)

- **Propósito:** Garantizar que el usuario tenga plan (crear FREE si no existe).
- **Depende de:** `req.user` (authenticateUser).
- **Lógica:** `prisma.userPlan.findUnique` → si no existe, crea User (upsert) + UserPlan FREE.
- **Salida:** `req.userPlan = plan`.
- **Usado en:** `/contracts`, `/contracts/preview`, `/contracts/generate`, `/quick-contract/preview`, `/quick-contract/generate`, `/legal/options`, `/user/plan`.

### planGuardContracts (`planGuard.ts`)

- **Propósito:** Restringir acceso según plan y categoría del contrato.
- **Lógica:** Detecta categoría (QUICK, LABORAL, OBRA, AVANZADO) y valida contra plan (FREE/PLUS/PREMIUM).
- **Usado en:** `/contracts/preview`, `/contracts/generate`, `/legal/options`.

### planGuardQuickContract (`planGuard.ts`)

- **Propósito:** Restringir contratos rápidos (categoría QUICK).
- **Lógica:** Cuenta quick_contract del mes actual; FREE limitado a 3.
- **Usado en:** `/quick-contract/preview`, `/quick-contract/generate`.

---

## 5️⃣ DATABASE STRUCTURE

### Datasource

```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")    # Pooler Supabase (pgBouncer)
  directUrl = env("DIRECT_URL")      # Conexión directa para migraciones
}
```

### Models Overview

| Model | Fields principales | Relations | Indexes |
|-------|--------------------|-----------|---------|
| **User** | id (uuid, PK), email (unique), name | contracts[], userPlan | email unique |
| **UserPlan** | id, userId (unique), planType, contractsUsed, contractsLimit | user | userId unique |
| **Contract** | id, contractId (unique), contractType, formData, pdfPath, userId, contractText | user | contractId unique |
| **Clause** | id, clauseCode (unique), category, title, clauseText, contractTypes[], typeSat | — | clauseCode unique |
| **ClauseVariable** | id, variable (unique), label | — | variable unique |
| **ContractArchetype** | clauseCode (unique), precioAlzado, administracion, etc. | — | clauseCode unique |
| **ContractTemplate** | contractType (unique), clauseCodes[] | — | contractType unique |
| **ContractTemplateLaboral** | contractType (unique), clauseCodes[] | — | contractType unique |
| **ContractArchetypeLaboral** | clauseCode, contractType, status | — | unique(clauseCode, contractType) |
| **QuickContractSection** | sectionCode (unique), sectionTitle, order | — | sectionCode unique |
| **QuickContractClause** | clauseCode (unique), sectionCode, clauseText | — | clauseCode unique |
| **QuickContractFormField** | field (unique), label, type, step | — | field unique |
| **QuickContractVariable** | variable (unique), label, type, source | — | variable unique |

### Enum PlanType

```
FREE | PLUS | PREMIUM
```

### Análisis de modelos clave

- **User:** Sincronizado con Supabase Auth por `id`.
- **UserPlan:** Relación 1:1 con User; almacena plan y límites.
- **Contract:** Vincula contrato generado con User; `contractType` puede ser tipo obra, laboral o `quick_contract`.
- **Clause:** Base de cláusulas reutilizables; `contractTypes` indica compatibilidad; `clauseText` contiene `{{variable}}`.

---

## 6️⃣ SUPABASE INTEGRATION

### Dónde se valida el JWT

- **Backend:** `auth.middleware.ts` → `supabase.auth.getUser(token)` con `SUPABASE_SERVICE_ROLE_KEY`.
- **Frontend:** Usa `@supabase/ssr` con `NEXT_PUBLIC_SUPABASE_ANON_KEY` para login/register/session.

### Cómo se crea `req.user`

1. Frontend envía `Authorization: Bearer <access_token>` (session de Supabase).
2. Backend extrae el token.
3. `authenticateUser` llama a `supabase.auth.getUser(token)`.
4. Si es correcto, asigna `req.user = data.user`.
5. `req.user` está tipado en `express.d.ts` (User de Supabase).

### Flujo de `userId`

- `req.user.id` (Supabase Auth) = `User.id` en BD.
- Se usa en: ensureUserPlan, planGuard, controllers (listContracts, generateContract, etc.).
- `prisma.contract.create` usa `userId`.
- `prisma.userPlan.findUnique({ where: { userId } })`.

---

## 7️⃣ CONTRACT ENGINE

### Flujo de generación de contratos (obra / laboral)

```
Frontend (contract-builder)
  → POST /contracts/generate
  Body: { contract_type, data, selected_clause_codes? }

Backend:
  1. authenticateUser
  2. ensureUserPlan
  3. planGuardContracts (categoría según contract_type, selected_clause_codes)
  4. contract.controller → generateContract
  5. contractAssembler.service → assembleContract
     - Si selected_clause_codes: usa esas cláusulas (modo avanzado)
     - Si no: template.service → ContractTemplate o ContractTemplateLaboral
     - Prisma: Clause, ContractTemplate, ContractTemplateLaboral
     - Reemplazo de {{variable}} con formData
     - Orden por SECTION_MAP, secciones, firmas
  6. pdf.service → generateFromHtml(contractText)
  7. Prisma: contract.create
  8. Response: PDF buffer + headers
```

### Flujo de contrato rápido

```
Frontend (quick-contract)
  → POST /quick-contract/generate
  Body: { data: Record<string, string> }

Backend:
  1. authenticateUser
  2. ensureUserPlan
  3. planGuardQuickContract (QUICK, límite 3/mes para FREE)
  4. quickContract.controller → generateQuickContract
  5. quickContract.service → assembleQuickContract
     - QuickContractSection, QuickContractClause, QuickContractVariable
     - Variables calculadas: monto_letras, anticipo, etc.
  6. pdf.service → generateFromHtml
  7. Prisma: contract.create (contractType: 'quick_contract')
  8. Response: PDF buffer
```

---

## 8️⃣ PDF GENERATION

### Servicios

| Servicio | Uso | Librería |
|----------|-----|----------|
| `pdf.service` | Principal (default) | Puppeteer (Chromium) |
| `pdfPlaywright.service` | Opcional | Playwright (Chromium) |

### Activación Playwright

- Variable: `USE_PLAYWRIGHT=true`.
- `pdf.service` hace `import('./pdfPlaywright.service')` si está activa.

### Flujo

1. Cargar `src/templates/contractTemplate.html`.
2. Reemplazar `{{CONTRACT_CONTENT}}` con HTML generado desde `contractText`.
3. `contractTextToHtml`: `##` → `<h2>`, saltos de línea, etc.
4. Lanzar navegador headless, `page.setContent`, `page.pdf`.
5. Retorno: `Buffer` del PDF.

---

## 9️⃣ FRONTEND ARCHITECTURE

### Páginas

| Ruta | Descripción | Auth |
|------|-------------|------|
| `/` | Landing | No |
| `/login` | Inicio de sesión | No |
| `/register` | Registro | No |
| `/dashboard` | Acciones principales, plan, contratos recientes | Sí |
| `/quick-contract` | Wizard contrato rápido | Sí |
| `/contract-builder` | Constructor avanzado | Sí |
| `/contracts` | Lista de contratos | Sí |
| `/config` | Configuración (placeholder) | Sí |

### Hooks

- **useUser:** `getUser` + `onAuthStateChange` para estado de sesión.
- **useUserPlan:** `GET /user/plan` para plan actual (FREE/PLUS/PREMIUM).

### Cliente API (`lib/api.ts`)

- `apiFetch(path, options)`: añade `Authorization: Bearer <session.access_token>`.
- Usa `NEXT_PUBLIC_API_URL` (backend).
- No lanza excepción por defecto; devuelve el `Response` para que el componente controle `res.ok`.

### Supabase Auth

- `createBrowserClient` con `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Login: `signInWithPassword`.
- Registro: `signUp`.
- Layout `(app)` redirige a `/login` si no hay usuario.

### Cómo el frontend llama al backend

1. Usuario hace submit en formularios (quick-contract, contract-builder).
2. Componente llama `apiFetch('/contracts/generate', { method: 'POST', body: JSON.stringify(...) })`.
3. `apiFetch` obtiene `session.access_token` y lo envía en `Authorization`.
4. Backend valida con Supabase y middlewares de plan.
5. Respuesta: PDF (blob) o JSON según endpoint.

---

## 🔟 PLAN SYSTEM

### Planes

| Plan | QUICK | LABORAL | OBRA | AVANZADO |
|------|-------|---------|------|----------|
| **FREE** | ✅ (3/mes) | ✅ | ❌ 403 | ❌ 403 |
| **PLUS** | ✅ | ✅ | ✅ | ❌ 403 |
| **PREMIUM** | ✅ | ✅ | ✅ | ✅ |

### Categorías de contrato

- **QUICK:** `quick_contract`.
- **LABORAL:** `laboral_indefinido`, `laboral_capacitacion`.
- **OBRA:** `precio_alzado`, `administracion`, `remodelacion`, `obra_parcial`, `servicios_tecnicos`.
- **AVANZADO:** cuando hay `selected_clause_codes` (constructor dinámico).

### Backend

- `ensureUserPlan`: crea plan FREE si no existe.
- `planGuardContracts`: bloquea OBRA/AVANZADO para FREE; AVANZADO para PLUS.
- `planGuardQuickContract`: cuenta quick_contract del mes; FREE limitado a 3.
- Mensajes 403: `error`, `message` (p. ej. "Plan limit reached", "Upgrade to PLUS").

### Frontend

- `useUserPlan`: obtiene plan para mostrar en UI.
- Dashboard: botones deshabilitados según plan (obra deshabilitada para FREE, avanzado para FREE y PLUS).
- `apiFetch`: no lanza; el componente comprueba `res.status === 403` y muestra el mensaje.

---

## 1️⃣1️⃣ DEPLOYMENT

### Arquitectura

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Frontend      │     │   Backend        │     │   Supabase       │
│   Next.js       │────▶│   Express        │────▶│   PostgreSQL     │
│   Render        │     │   Render         │     │   Auth           │
│   tuvia.onrender│     │   tuvia-api      │     │                  │
└─────────────────┘     └─────────────────┘     └─────────────────┘
```

### Frontend en Render

- Web service.
- Build: `npm install && npm run build`.
- Start: `npm start`.
- Env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL`.

### Backend en Render

- Web service.
- Build: `prisma generate && tsc` (+ instalación de Chromium si se usa Puppeteer).
- Start: `node dist/app.js`.
- Env: `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PORT`, etc.

### Base de datos (Supabase)

- PostgreSQL.
- `DATABASE_URL`: pooler (pgBouncer) para runtime.
- `DIRECT_URL`: conexión directa para migraciones.

### CORS

- Orígenes permitidos: `http://localhost:3000`, `http://localhost:3001`, `https://tuvia.onrender.com`.

---

## 1️⃣2️⃣ POTENTIAL REFACTOR RISKS

### Rutas

- Rutas centralizadas en `app.ts`; modularizar implicaría cambios en imports y montaje.
- Riesgo bajo si se mantiene la misma interfaz de router.

### Imports

- Controllers importan servicios con rutas relativas (`../services/...`).
- Middleware importa Prisma y tipos.
- Servicios comparten `prisma` como singleton; cambios en su ubicación pueden afectar imports.

### Middleware

- Orden fijo: authenticateUser → ensureUserPlan → planGuard.
- `planGuard` duplica lógica de `getOrCreateUserPlan` (redundancia con `ensureUserPlan`).
- Riesgo medio: refactors deben preservar orden y dependencias.

### Prisma

- Singleton en `lib/prisma.ts`; uso global en servicios y middleware.
- `$queryRawUnsafe("SELECT 1")` por compatibilidad con pgBouncer.
- Riesgo alto: mover Prisma o cambiar modelo de acceso puede afectar todo el backend.

### PDF

- `pdf.service` importa dinámicamente `pdfPlaywright.service` según env.
- Rutas a templates y `process.cwd()`; pueden fallar si cambia la estructura de carpetas.

### Frontend

- `apiFetch` centralizado; cambios afectan todas las llamadas.
- Layout `(app)` protege rutas; cambios en rutas protegidas pueden romper auth.

---

## 1️⃣3️⃣ PREPARE FOR MODULAR ARCHITECTURE

### Estructura sugerida (sin implementar)

```
backend/
├── core/                    # Infraestructura compartida
│   ├── auth/
│   │   └── auth.middleware.ts
│   ├── db/
│   │   └── prisma.ts
│   ├── errors/              # Handlers, tipos de error
│   └── config/
│
├── modules/
│   ├── user/
│   │   ├── user.controller.ts
│   │   ├── user.routes.ts
│   │   ├── ensureUserPlan.ts
│   │   └── planGuard.ts (o shared)
│   │
│   ├── plan/
│   │   ├── planGuard.ts
│   │   ├── ensureUserPlan.ts
│   │   └── types/
│   │
│   ├── contracts/
│   │   ├── contract.controller.ts
│   │   ├── contract.routes.ts
│   │   └── services/
│   │       ├── contractAssembler.service.ts
│   │       ├── template.service.ts
│   │       └── legalEngine.service.ts
│   │
│   ├── quick-contract/
│   │   ├── quickContract.controller.ts
│   │   ├── quickContract.routes.ts
│   │   └── quickContract.service.ts
│   │
│   ├── legal/
│   │   ├── legal.controller.ts
│   │   └── legal.routes.ts
│   │
│   └── pdf/
│       ├── pdf.service.ts
│       └── pdfPlaywright.service.ts
│
├── prisma/                  # Sin cambios
└── app.ts                   # Montaje de módulos
```

### Pasos recomendados para el refactor

1. **Fase 1:** Extraer `core/` (prisma, auth) y mantener imports actuales.
2. **Fase 2:** Crear módulo `plan` (ensureUserPlan, planGuard) y usarlo desde rutas existentes.
3. **Fase 3:** Mover controllers y routes por dominio (contracts, quick-contract, legal, user).
4. **Fase 4:** Mover servicios dentro de cada módulo o en carpeta shared.
5. **Fase 5:** Unificar `getOrCreateUserPlan` entre ensureUserPlan y planGuard para evitar duplicación.
6. **Validación:** Tests de integración por módulo; validar en staging antes de producción.

### Dependencias a respetar

- `authenticateUser` debe ejecutarse antes de cualquier middleware que use `req.user`.
- `ensureUserPlan` antes de `planGuard`.
- Prisma como singleton compartido.
- No cambiar el esquema de BD en el refactor; solo reorganizar código.

---

*Fin del informe de arquitectura TUVIA — No se ha modificado código en este proceso.*
