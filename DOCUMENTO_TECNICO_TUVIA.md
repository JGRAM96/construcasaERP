# Documento Técnico Maestro — TUVIA SaaS

**Sistema:** Constructor de Contratos de Obra y Laborales México  
**Versión:** 3.0.0  
**Última actualización:** Marzo 2026

---

## 1. Arquitectura general del sistema

### 1.1 Stack tecnológico

| Capa | Tecnología |
|------|------------|
| **Frontend** | Next.js 15 (App Router), React 19, Tailwind CSS |
| **Backend** | Node.js + Express |
| **ORM** | Prisma |
| **Base de datos** | PostgreSQL (Supabase) con Connection Pooler (pgBouncer) |
| **Autenticación** | Supabase Auth |
| **Generación PDF** | Puppeteer (Chromium) / Playwright (opcional) |
| **Infraestructura** | Render (Web Services) |
| **Control de versiones** | GitHub |

### 1.2 Diagrama de arquitectura

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         USUARIO (Navegador)                              │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  FRONTEND (Next.js 15)                                                  │
│  https://tuvia.onrender.com                                             │
│  - App Router                                                           │
│  - Supabase Auth (session, JWT)                                         │
│  - apiFetch() con Authorization: Bearer <token>                          │
│  - Rutas: /dashboard, /contract-builder, /quick-contract, /contracts    │
│  - Protección: (app)/layout.tsx → useUser → redirect /login si no auth │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │ HTTP/HTTPS
                                 │ CORS: tuvia.onrender.com, localhost
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  BACKEND (Express)                                                       │
│  https://tuvia-api.onrender.com                                         │
│  - dotenv/config (carga antes de todo)                                   │
│  - Middleware CORS                                                       │
│  - Global error handler                                                  │
│  - authenticateUser → ensureUserPlan → planGuard (si aplica)            │
│  - Rutas: /contracts, /legal, /quick-contract                            │
│  - testDatabase() al inicio (SELECT 1 vía queryRawUnsafe)                │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │
          ┌──────────────────────┼──────────────────────┐
          ▼                      ▼                      ▼
┌─────────────────┐   ┌──────────────────┐   ┌─────────────────────────┐
│  Prisma ORM     │   │  Supabase Auth    │   │  Puppeteer / Playwright  │
│  (Singleton)    │   │  getUser(token)   │   │  PDF generation         │
│  DATABASE_URL   │   │  SERVICE_ROLE     │   │  USE_PLAYWRIGHT=true    │
│  DIRECT_URL     │   │                  │   │  opcional               │
└────────┬────────┘   └──────────────────┘   └─────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  SUPABASE POSTGRESQL                                                     │
│  - Pooler (puerto 6543) para runtime                                     │
│  - Direct (puerto 5432) para migraciones                                 │
│  - Tablas: User, UserPlan, Contract, Clause, ContractTemplate,          │
│    ContractTemplateLaboral, ContractArchetype, ContractArchetypeLaboral, │
│    ClauseVariable, ClauseVariableLaboral, QuickContract*                 │
└─────────────────────────────────────────────────────────────────────────┘
```

### 1.3 Flujo completo de request (con planes SaaS)

```
1. Usuario hace acción en frontend (ej: generar contrato)
2. Frontend: apiFetch("/contracts/generate", { method: "POST", body: {...} })
   - Obtiene session.access_token de Supabase
   - Añade header Authorization: Bearer <jwt>
   - Envía a NEXT_PUBLIC_API_URL + path (ej: https://tuvia-api.onrender.com)
3. Backend Express recibe la petición
4. CORS valida el origin
5. authenticateUser: extrae Bearer token → supabase.auth.getUser(token)
   - Si válido: req.user = data.user, next()
   - Si no: 401
6. ensureUserPlan: busca UserPlan por userId
   - Si no existe: crea User (upsert) + UserPlan FREE (contracts_limit: 3)
   - req.userPlan = plan, next()
7. planGuardContracts / planGuardQuickContract (según ruta):
   - Detecta categoría (quick, laboral, obra, avanzado)
   - Aplica permisos según plan (FREE/PLUS/PREMIUM)
   - FREE obra/avanzado → 403; FREE quick → límite 3/mes
8. Controller ejecuta lógica
9. Prisma realiza queries a PostgreSQL
10. pdfService genera PDF con Puppeteer (o Playwright si USE_PLAYWRIGHT=true)
11. Backend responde con PDF o JSON
12. Frontend procesa la respuesta
```

### 1.4 Flujo de autenticación

```
REGISTRO:
  Usuario → /register → supabase.auth.signUp({ email, password })
  → Si confirmation ON: mensaje "revisa tu correo"
  → Si confirmation OFF: session creada → redirect /dashboard

LOGIN:
  Usuario → /login → supabase.auth.signInWithPassword({ email, password })
  → session.access_token almacenado por @supabase/ssr
  → redirect /dashboard

PETICIONES API:
  apiFetch() → supabase.auth.getSession() → access_token
  → headers: Authorization: Bearer <access_token>
  → Backend: supabase.auth.getUser(token) con SERVICE_ROLE_KEY
  → req.user disponible en controllers
  → ensureUserPlan garantiza req.userPlan
```

---

## 2. Sistema de planes SaaS

### 2.1 Planes y permisos

| Plan | QUICK | LABORAL | OBRA | AVANZADO |
|------|-------|---------|------|----------|
| **FREE** | Máx. 3/mes | ✅ Permitido | ❌ 403 Upgrade | ❌ 403 Upgrade |
| **PLUS** | Ilimitado | ✅ | ✅ | ❌ 403 Upgrade |
| **PREMIUM** | Ilimitado | ✅ | ✅ | ✅ |

### 2.2 Categorías de contrato

| Categoría | Cómo se detecta |
|-----------|------------------|
| **quick** | `contract_type === 'quick_contract'` |
| **laboral** | `laboral_indefinido`, `laboral_capacitacion` |
| **obra** | `precio_alzado`, `administracion`, `remodelacion`, `obra_parcial`, `servicios_tecnicos` |
| **avanzado** | `selected_clause_codes` presente (constructor avanzado con cláusulas custom) |

### 2.3 Middleware de planes

| Middleware | Orden | Propósito |
|------------|-------|-----------|
| **authenticateUser** | 1º | Valida JWT con Supabase, setea req.user |
| **ensureUserPlan** | 2º | Garantiza UserPlan; crea FREE si no existe. req.userPlan |
| **planGuardContracts** | 3º | Permisos para /contracts/preview, /contracts/generate |
| **planGuardQuickContract** | 3º | Permisos y límite 3/mes para /quick-contract |

### 2.4 Respuestas 403

- **Límite FREE alcanzado (quick):** `{ error: "Plan limit reached", message: "Free plan allows 3 contracts per month" }`
- **Obra/avanzado (FREE):** `{ error: "Upgrade required", message: "Upgrade to PLUS to access construction contracts" }`
- **Avanzado (PLUS):** `{ error: "Upgrade required", message: "Upgrade to PREMIUM to access advanced contracts" }`

---

## 3. Tipos de contrato soportados

### 3.1 Contratos de construcción (obra)

| Código | Etiqueta |
|--------|----------|
| precio_alzado | Precio alzado |
| administracion | Administración |
| remodelacion | Remodelación |
| obra_parcial | Obra parcial |
| servicios_tecnicos | Servicios técnicos |

### 3.2 Contratos laborales

| Código | Etiqueta |
|--------|----------|
| laboral_indefinido | Laboral indefinido |
| laboral_capacitacion | Contrato de capacitación |

### 3.3 Flujo según tipo

- **Construcción:** usa `ContractTemplate`, `ContractArchetype`, `Clause`, `ClauseVariable`
- **Laboral:** usa `ContractTemplateLaboral`, `ContractArchetypeLaboral`, `Clause`, `ClauseVariableLaboral`
- **Rápido:** usa `QuickContractSection`, `QuickContractClause`, `QuickContractFormField`, `QuickContractVariable`

---

## 4. Estructura del repositorio

```
gen-cont/
├── backend/                         # API Express + Prisma
│   ├── src/
│   │   ├── app.ts                   # Entry point, CORS, rutas, error handler
│   │   ├── controllers/             # contract, legal, quickContract
│   │   ├── routes/                  # contract, legal, quickContract
│   │   ├── services/                # legalEngine, contractAssembler, template,
│   │   │                            # pdf, pdfPlaywright, quickContract, ai
│   │   ├── middleware/              # auth, ensureUserPlan, planGuard
│   │   ├── lib/                     # prisma.ts (singleton)
│   │   ├── types/                   # express.d.ts, contractCategory.ts
│   │   └── templates/               # contractTemplate.html
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   ├── scripts/                     # importLegalData, importQuickContract, etc.
│   ├── package.json
│   └── .env.example
│
├── frontend/                        # Next.js App Router
│   ├── app/
│   │   ├── (app)/                   # Rutas protegidas (layout con useUser)
│   │   │   ├── layout.tsx            # Sidebar, Topbar, redirect si no auth
│   │   │   ├── dashboard/
│   │   │   ├── contracts/
│   │   │   ├── quick-contract/
│   │   │   ├── contract-builder/
│   │   │   └── config/
│   │   ├── login/
│   │   ├── register/
│   │   ├── layout.tsx
│   │   └── page.tsx                 # Landing
│   ├── components/ui/
│   ├── hooks/                       # useUser
│   ├── lib/                         # supabaseClient, api (apiFetch), utils
│   └── package.json
│
├── data/                            # CSVs para importación
├── generated-contracts/             # PDFs generados (local, efímero en Render)
└── DOCUMENTO_TECNICO_TUVIA.md
```

---

## 5. Backend (API)

### 5.1 Resumen de endpoints

| Método | Endpoint | Auth | Middleware | Propósito |
|--------|----------|------|------------|-----------|
| GET | /health | No | - | Health check |
| GET | /contracts | Sí | auth, ensureUserPlan | Lista contratos del usuario |
| POST | /contracts/preview | Sí | auth, ensureUserPlan, planGuardContracts | Vista previa texto contrato |
| POST | /contracts/generate | Sí | auth, ensureUserPlan, planGuardContracts | Genera PDF contrato avanzado |
| GET | /quick-contract/form | No | - | Campos del formulario rápido |
| POST | /quick-contract/preview | Sí | auth, ensureUserPlan, planGuardQuickContract | Vista previa contrato rápido |
| POST | /quick-contract/generate | Sí | auth, ensureUserPlan, planGuardQuickContract | Genera PDF contrato rápido |
| GET | /legal/options | Sí | auth, ensureUserPlan | Cláusulas por tipo (construcción + laboral) |
| GET | /legal/variables | No | - | Variables de una cláusula |

### 5.2 Detalle por endpoint

#### GET /contracts
- **Input:** Bearer token
- **Output:** `{ contracts: [{ contractId, contractType, formData, createdAt }] }`

#### POST /contracts/preview
- **Input:** `{ contract_type, data, selected_clause_codes? }` o `contractType` / `req.query.contractType`
- **Output:** `{ contractText }` o `{ validation_error, message, missing }`
- **Plan:** FREE bloquea obra/avanzado

#### POST /contracts/generate
- **Input:** Igual que preview
- **Output:** PDF + header `X-Contract-Id`
- **Plan:** Misma lógica de permisos que preview

#### GET /quick-contract/form
- **Output:** `[{ field, label, type, required, step, placeholder }]`

#### POST /quick-contract/preview | POST /quick-contract/generate
- **Input:** `{ data: Record<string, string> }`
- **Output:** `{ contractText }` o PDF
- **Plan:** FREE limitado a 3 contratos quick/mes (cuenta desde BD)

#### GET /legal/options
- **Input:** Query `contractType` (requerido), `clientType` (opcional)
- **Output:** `[{ clauseCode, category, title, status, enabled, locked, resume, variables }]`
- **Auth:** Requerida (ensureUserPlan corre antes)

#### GET /legal/variables
- **Input:** Query `clauseCode`
- **Output:** `{ variables: [{ variable, label }] }`

---

## 6. Base de datos (Prisma)

### 6.1 Datasource

```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")    # Pooler: puerto 6543, pgbouncer=true
  directUrl = env("DIRECT_URL")      # Direct: puerto 5432, migraciones
}
```

### 6.2 Modelos principales

| Modelo | Propósito |
|--------|------------|
| **User** | Usuarios (id = auth.users.id de Supabase) |
| **UserPlan** | Plan SaaS (userId, planType, contractsUsed, contractsLimit). 1:1 con User |
| **Contract** | Contratos generados (contractId, contractType, formData, pdfPath, userId) |
| **Clause** | Cláusulas base (contractTypes[], typeSat, clauseText con {{var}}) |
| **ClauseVariable** | variable → label (construcción) |
| **ClauseVariableLaboral** | variable → label (laboral) |
| **ContractArchetype** | OBL/REC/COND/OPC por tipo construcción |
| **ContractArchetypeLaboral** | (clauseCode, contractType, status) por tipo laboral |
| **ContractTemplate** | clauseCodes por contractType (construcción) |
| **ContractTemplateLaboral** | clauseCodes por contractType (laboral) |
| **QuickContractSection** | Secciones del contrato rápido |
| **QuickContractClause** | Cláusulas del contrato rápido |
| **QuickContractFormField** | Campos del wizard |
| **QuickContractVariable** | Variables del contrato rápido |

### 6.3 Enum PlanType

```
FREE | PLUS | PREMIUM
```

---

## 7. Sistema de generación de contratos

### 7.1 Flujo general

```
Formulario (frontend)
    ↓
POST /contracts/generate o /quick-contract/generate
    ↓
authenticateUser → ensureUserPlan → planGuard
    ↓
Controller valida (VALID_CONTRACT_TYPES, REQUIRED_FIELDS_BY_TYPE)
    ↓
Servicio de ensamblado (contractAssembler o quickContract)
    ↓
Obtiene cláusulas (Clause + Template o QuickContract*)
    ↓
Reemplaza {{variable}} con formData
    ↓
contractText (markdown)
    ↓
pdfService: contractText → HTML → Puppeteer/Playwright → PDF
    ↓
Guarda en Contract + archivo local
    ↓
Response: PDF buffer
```

### 7.2 Motor legal (legalEngine.service)

- **Construcción:** `ContractArchetype` (columnas precioAlzado, administracion, remodelacion, etc.)
- **Laboral:** `ContractArchetypeLaboral` (clause_code, contract_type, status)
- **Variables:** `ClauseVariable` o `ClauseVariableLaboral` según tipo

### 7.3 PDF

- **Puppeteer:** por defecto. Chrome instalado con `npx puppeteer browsers install chrome` en build
- **Playwright:** activar con `USE_PLAYWRIGHT=true`
- Args Puppeteer: `--no-sandbox`, `--disable-setuid-sandbox`, `--disable-dev-shm-usage`
- Template: `src/templates/contractTemplate.html`, placeholder `{{CONTRACT_CONTENT}}`

---

## 8. Diagramas de flujo

### 8.1 Generación de contrato (con plan guard)

```mermaid
flowchart TB
    subgraph Frontend
        A[Usuario completa formulario]
        B[apiFetch POST /contracts/generate]
    end

    subgraph Backend
        C[authenticateUser]
        D[ensureUserPlan]
        E[planGuardContracts]
        F{Plan + categoría OK?}
        G[Controller]
        H[contractAssembler]
        I[pdfService]
        J[prisma.contract.create]
    end

    subgraph DB
        K[(PostgreSQL)]
    end

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F -->|OK| G
    F -->|403| X[Respuesta 403]
    G --> H
    H --> I
    I --> J
    J --> K
```

### 8.2 Secuencia detallada generación

```mermaid
sequenceDiagram
    participant U as Usuario
    participant F as Frontend
    participant B as Backend
    participant Auth as authenticateUser
    participant Plan as ensureUserPlan
    participant Guard as planGuard
    participant LE as legalEngine / contractAssembler
    participant P as Prisma
    participant PDF as Puppeteer/Playwright

    U->>F: Completa formulario
    F->>F: apiFetch (Bearer token)
    F->>B: POST /contracts/generate
    B->>Auth: validate JWT
    Auth->>B: req.user
    B->>Plan: ensure plan exists
    Plan->>P: findUnique UserPlan / create FREE
    Plan->>B: req.userPlan
    B->>Guard: check category + permissions
    alt FREE + obra/avanzado
        Guard->>F: 403 Upgrade required
    else OK
        Guard->>LE: assembleContract
        LE->>P: getTemplate, clause.findMany
        LE->>LE: replaceVariables → contractText
        LE->>PDF: generateFromHtml
        PDF->>B: buffer PDF
        B->>P: contract.create
        B->>F: PDF + X-Contract-Id
    end
    F->>U: Descarga
```

### 8.3 Flujo de planes (ensureUserPlan + planGuard)

```mermaid
flowchart LR
    subgraph Request
        A[req.user.id]
    end

    subgraph ensureUserPlan
        B[findUnique UserPlan]
        C{Existe?}
        D[upsert User]
        E[create UserPlan FREE]
        F[req.userPlan = plan]
    end

    subgraph planGuard
        G[contractType / category]
        H{Plan + category}
        I[next]
        J[403]
    end

    A --> B
    B --> C
    C -->|No| D
    D --> E
    C -->|Sí| F
    E --> F
    F --> G
    G --> H
    H -->|Permitido| I
    H -->|Bloqueado| J
```

---

## 9. Frontend

### 9.1 Páginas

| Página | Ruta | Protegida | Propósito |
|--------|------|------------|-----------|
| **Landing** | / | No | Hero, tipos de contrato, CTA |
| **Dashboard** | /dashboard | Sí | 3 acciones, stats, contratos recientes |
| **Contrato rápido** | /quick-contract | Sí | Wizard 3 pasos |
| **Constructor** | /contract-builder | Sí | Tipo (optgroups), cliente, cláusulas |
| **Mis contratos** | /contracts | Sí | Lista, descarga |
| **Config** | /config | Sí | Placeholder |
| **Login** | /login | No | signInWithPassword |
| **Register** | /register | No | signUp |

### 9.2 Acciones del Dashboard

1. **Crear contrato rápido** → /quick-contract
2. **Crear contrato avanzado** → /contract-builder
3. **Crear contrato laboral** → /contract-builder?type=laboral_indefinido

### 9.3 API (lib/api.ts)

- **API_URL:** `NEXT_PUBLIC_API_URL` (default `http://localhost:3000` — en local debe ser `http://localhost:10000` si el backend corre en 10000)
- **getAuthHeaders():** obtiene session, añade `Authorization: Bearer`
- **apiFetch(path, options):** fetch con auth automático

---

## 10. Variables de entorno

### Backend (backend/.env)

| Variable | Descripción | Ejemplo |
|----------|-------------|---------|
| DATABASE_URL | URL pooler Supabase (pgBouncer) | `postgresql://...@host:6543/postgres?pgbouncer=true&connection_limit=1` |
| DIRECT_URL | URL directa (migraciones) | `postgresql://...@host:5432/postgres` |
| SUPABASE_URL | URL proyecto Supabase | `https://xxx.supabase.co` |
| SUPABASE_SERVICE_ROLE_KEY | Clave service role | — |
| PORT | Puerto servidor | 10000 |
| OPENAI_API_KEY | (Opcional) Mejora de redacción | sk-... |
| USE_PLAYWRIGHT | (Opcional) true = Playwright en vez de Puppeteer | true |
| PUPPETEER_CACHE_DIR | Cache de Chrome (Puppeteer) | `./node_modules/.cache/puppeteer` |

### Frontend (frontend/.env.local)

| Variable | Descripción |
|----------|-------------|
| NEXT_PUBLIC_SUPABASE_URL | URL Supabase |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Clave anon |
| NEXT_PUBLIC_API_URL | URL backend (ej: https://tuvia-api.onrender.com, local: http://localhost:10000) |

---

## 11. Integración Supabase, GitHub, Render

### 11.1 Supabase

- **Auth:** signUp, signInWithPassword, getSession, getUser (service role en backend)
- **PostgreSQL:** Datasource Prisma con pooler + direct
- **Connection:** `$queryRawUnsafe("SELECT 1")` para evitar prepared statements con pgBouncer

### 11.2 GitHub

- Repositorio principal del proyecto
- Render conecta vía GitHub para deploy automático

### 11.3 Render

| Servicio | Root | Build | Start | Env |
|----------|------|-------|-------|-----|
| **Frontend** | frontend | `npm install && npm run build` | `npm start` | NEXT_PUBLIC_* |
| **Backend** | backend | `prisma generate && tsc && npx puppeteer browsers install chrome` | `node dist/app.js` | DATABASE_URL, DIRECT_URL, SUPABASE_*, PORT, etc. |

**CORS:** `https://tuvia.onrender.com`, `http://localhost:3000`, `http://localhost:3001`

---

## 12. Estructura de usuarios y pagos

### 12.1 Modelo de usuarios

| Entidad | Origen | Relación |
|---------|--------|----------|
| **Supabase Auth** | auth.users | Usuario registrado, JWT |
| **User** (Prisma) | upsert en ensureUserPlan / planGuard | id = auth.users.id, email |
| **UserPlan** | ensureUserPlan crea FREE si no existe | 1:1 con User |
| **Contract** | Generados por el usuario | N:1 con User |

### 12.2 Planes (sin pagos integrados)

| Campo | Descripción |
|-------|-------------|
| planType | FREE, PLUS, PREMIUM |
| contractsUsed | Contador (no siempre actualizado automáticamente) |
| contractsLimit | Límite para FREE (3 para quick) |

**Nota:** No hay integración de pagos (Stripe, etc.). Los planes se gestionan manualmente en BD. Un usuario puede tener plan PLUS o PREMIUM vía update directo en `user_plans`.

### 12.3 Flujo de upgrade (futuro)

- Hoy: cambio manual en BD (`UPDATE user_plans SET plan_type = 'PLUS' WHERE user_id = '...'`)
- Futuro: webhook Stripe / portal de cliente → actualizar `plan_type`

---

## 13. Flujo completo del usuario

```
1. Landing → / → Ver tipos de contrato
2. Register → /register → signUp → (confirmación si ON) → /login
3. Login → signInWithPassword → session → /dashboard
4. Dashboard → useUser → si no user → /login
5. Dashboard → GET /contracts → lista contratos (ensureUserPlan crea FREE si nuevo)
6. Crear contrato:
   - Rápido: /quick-contract → wizard → POST /quick-contract/generate
     - planGuard: FREE max 3/mes, PLUS/PREMIUM ilimitado
   - Avanzado: /contract-builder → tipo, cláusulas → POST /contracts/generate
     - planGuard: FREE solo laboral; obra/avanzado → 403
   - Laboral: /contract-builder?type=laboral_indefinido
7. Descarga: Response PDF → blob → <a download>
```

---

## 14. Estado actual del proyecto

### Completado

- Autenticación Supabase (login, registro, rutas protegidas)
- Sistema de planes SaaS (UserPlan, ensureUserPlan, planGuard)
- Categorías de contrato (quick, laboral, obra, avanzado)
- Permisos por plan (FREE/PLUS/PREMIUM)
- Límite 3 contratos quick/mes para FREE
- Contratos de construcción (5 tipos obra)
- Contratos laborales (2 tipos)
- Generador rápido (wizard)
- Generador avanzado (cláusulas dinámicas)
- Integración Supabase pooler (directUrl)
- Puppeteer en Render (Chrome en build)
- Opción Playwright (USE_PLAYWRIGHT)
- Diagnósticos (error handler, testDatabase, logs)
- Landing, dashboard, contract builder
- Contract builder con optgroups

### Pendiente o futuro

- Integración de pagos (Stripe / portal)
- Actualización automática de contractsUsed
- Almacenamiento persistente de PDFs (S3/Supabase Storage)
- Panel administrativo
- Tests unitarios y E2E
- Rate limiting

---

## 15. Mejoras recomendadas

| Área | Recomendación |
|------|---------------|
| **API URL** | Configurar `NEXT_PUBLIC_API_URL=http://localhost:10000` en local (backend en 10000) |
| **Validación** | Zod/Joi para bodies y queries |
| **Caching** | Cachear /legal/options y /quick-contract/form |
| **Prisma** | Índices en userId, contractId, createdAt para quick count |
| **Seguridad** | Rate limiting, sanitización de inputs |
| **PDFs** | Subir a Supabase Storage o S3 |
| **Pagos** | Stripe Checkout / Customer Portal → webhook → update plan_type |
| **contractsUsed** | Incrementar al crear contrato o deprecar si se usa count de BD |
| **Tests** | Unitarios en servicios, E2E en flujos críticos |
| **Logs** | Logging estructurado (Pino) |
| **Puppeteer** | Actualizar si 23.x deprecated |

---

## 16. Diagrama resumen — Flujo de generación de contratos

```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│  Formulario │───►│  apiFetch   │───►│  Backend    │───►│  Auth +     │
│  (Frontend) │    │  Bearer     │    │  Express    │    │  Plan       │
└─────────────┘    └─────────────┘    └─────────────┘    └──────┬──────┘
                                                                │
                    ┌───────────────────────────────────────────┘
                    │
                    ▼
┌───────────────────────────────────────────────────────────────────────┐
│  planGuard: ¿Plan + categoría permitidos?                               │
│  FREE: quick (≤3/mes), laboral ✓ | obra, avanzado ✗                    │
│  PLUS: quick, laboral, obra ✓ | avanzado ✗                            │
│  PREMIUM: todo ✓                                                       │
└───────────────────────────────────┬───────────────────────────────────┘
                                    │ OK
                                    ▼
┌───────────────────┐    ┌───────────────────┐    ┌───────────────────┐
│  contractAssembler │───►│  Reemplazar       │───►│  pdfService       │
│  o quickContract   │    │  {{vars}}         │    │  Puppeteer/       │
│  service            │    │  contractText     │    │  Playwright       │
└───────────────────┘    └───────────────────┘    └─────────┬─────────┘
                                                             │
                                                             ▼
┌───────────────────┐    ┌───────────────────┐
│  prisma.contract  │◄───│  PDF buffer       │
│  .create          │    │  + archivo local  │
└─────────┬─────────┘    └───────────────────┘
          │
          ▼
┌───────────────────┐
│  Response: PDF    │
│  X-Contract-Id    │
└───────────────────┘
```

---

*Fin del documento técnico maestro TUVIA SaaS v3.0*
