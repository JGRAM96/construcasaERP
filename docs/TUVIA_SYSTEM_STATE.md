# TUVIA — Estado Actual del Sistema

**Documento técnico de referencia**  
**Última actualización:** Marzo 2026  
**Objetivo:** Permitir que cualquier desarrollador comprenda el estado actual del proyecto SaaS TUVIA.

---

## 1. Resumen del sistema

### ¿Qué es TUVIA?

**TUVIA** es un SaaS para generación de contratos de construcción y laborales (México). Permite a usuarios autenticados crear contratos mediante plantillas o selección dinámica de cláusulas, con generación de PDF.

### Propósito

- Reducir el tiempo de creación de contratos de obra (precio alzado, administración, remodelación, etc.).
- Ofrecer contratos laborales (indefinido, capacitación).
- Proporcionar un contrato rápido guiado (wizard).
- Gestionar planes SaaS (FREE, PLUS, PREMIUM) con límites y restricciones por categoría.

### Stack tecnológico

| Componente | Tecnología |
|------------|------------|
| **Autenticación** | Supabase Auth |
| **Backend** | Node.js + Express |
| **ORM** | Prisma |
| **Base de datos** | PostgreSQL (Supabase) |
| **Frontend** | Next.js (App Router) |
| **PDF** | Puppeteer / Playwright |
| **Despliegue** | Render |

---

## 2. Infraestructura

### Frontend

- **Framework:** Next.js (App Router)
- **Hosting:** Render (Web Service)
- **URL típica:** `https://tuvia.onrender.com`

### Backend

- **Runtime:** Node.js
- **Framework:** Express
- **Hosting:** Render (Web Service)
- **URL típica:** `https://tuvia-api.onrender.com`

### Base de datos

- **Motor:** PostgreSQL
- **Proveedor:** Supabase
- **Conexión:** `DATABASE_URL` (pooler) + `DIRECT_URL` (directa para migraciones)

### Autenticación

- **Proveedor:** Supabase Auth
- **JWT:** validación con `Authorization: Bearer <token>`

### Storage

- **Proveedor:** Supabase Storage (disponible, uso limitado en la implementación actual)

### Control de versiones

- **Plataforma:** GitHub

---

## 3. Arquitectura del backend

### Estructura modular

```
backend/src/
├── core/                    # Infraestructura compartida
│   ├── auth/
│   │   └── auth.middleware.ts
│   ├── db/
│   │   └── prisma.ts
│   ├── plans/
│   │   ├── ensureUserPlan.ts
│   │   ├── plan.service.ts
│   │   └── planGuard.ts
│   └── organizations/
│       └── organization.middleware.ts
│
├── modules/                 # Módulos de dominio
│   ├── contracts/
│   │   ├── controllers/
│   │   ├── routes/
│   │   └── services/
│   ├── quick-contract/
│   │   ├── controllers/
│   │   ├── routes/
│   │   └── services/
│   ├── legal/
│   │   ├── controllers/
│   │   ├── routes/
│   │   └── services/
│   ├── pdf/
│   │   └── services/
│   ├── user/
│   │   ├── controllers/
│   │   └── routes/
│   └── organizations/
│       ├── controllers/
│       ├── routes/
│       └── services/
│
├── types/
├── app.ts
└── templates/
```

### Propósito de cada módulo

| Módulo | Propósito |
|--------|-----------|
| **contracts** | Contratos avanzados (obra + laborales), plantillas, cláusulas dinámicas |
| **quick-contract** | Contrato rápido en wizard (3 pasos) |
| **legal** | Motor legal: cláusulas disponibles, variables |
| **pdf** | Generación de PDF (Puppeteer / Playwright) |
| **user** | Plan del usuario actual |
| **organizations** | Multiempresa: crear organizaciones, listar por usuario |

---

## 4. Core del sistema

### auth.middleware

- **Ubicación:** `src/core/auth/auth.middleware.ts`
- **Función:** `authenticateUser`
- **Responsabilidades:**
  - Extrae el token JWT del header `Authorization: Bearer <token>`
  - Valida el token con `supabase.auth.getUser(token)`
  - Asigna `req.user` con el usuario de Supabase
  - Responde 401 si no hay token o es inválido

### Prisma Client

- **Ubicación:** `src/core/db/prisma.ts`
- **Patrón:** Singleton para evitar múltiples instancias en hot-reload
- **Variables:** `DATABASE_URL` (pooler), `DIRECT_URL` (directa)

### Plan System

- **ensureUserPlan:** Asegura que cada usuario autenticado tenga un plan. Si no existe, crea uno FREE.
- **planGuard:** Valida permisos según plan y categoría del contrato antes de ejecutar controllers.
- **plan.service:** Lógica central de planes: categorías, acceso y límites.

### Organization Middleware

- **Ubicación:** `src/core/organizations/organization.middleware.ts`
- **Función:** Obtiene `organizationId` de header o query y lo asigna a `req.organizationId`
- **Estado actual:** Creado pero no aplicado de forma global; organizaciones existen pero contratos siguen ligados a `userId`.

---

## 5. Sistema de planes

### Planes disponibles

| Plan | Categorías permitidas | Límite quick contracts |
|------|-----------------------|-------------------------|
| **FREE** | quick, laboral | 3 por mes |
| **PLUS** | quick, laboral, obra | Ilimitado |
| **PREMIUM** | quick, laboral, obra, advanced | Ilimitado |

### Categorías de contrato

| Categoría | Descripción | Ejemplos |
|-----------|-------------|----------|
| **quick** | Contrato rápido | `quick_contract` |
| **laboral** | Contratos laborales | `laboral_indefinido`, `laboral_capacitacion` |
| **obra** | Contratos de construcción | `precio_alzado`, `administracion`, `remodelacion`, etc. |
| **advanced** | Constructor avanzado con cláusulas seleccionadas | `selected_clause_codes` presente |

### Restricciones por plan

- **FREE:** OBRA y ADVANCED denegados (403).
- **PLUS:** ADVANCED denegado (403).
- **PREMIUM:** Acceso completo.

### Límite quick para FREE

- Se cuenta el número de contratos `quick_contract` del mes actual en BD.
- Si `count >= 3`, se responde 403 con mensaje "Free plan allows 3 contracts per month".

---

## 6. Base de datos

### Tablas principales

| Tabla | Propósito |
|-------|-----------|
| **User** | Usuarios (id = Supabase auth, email, name) |
| **user_plans** | Plan SaaS por usuario (planType, contractsUsed, contractsLimit) |
| **organizations** | Organizaciones (name, ownerId, planType) |
| **organization_users** | Membresía usuario–organización (organizationId, userId, role) |
| **contracts** | Contratos generados (contractType, formData, contractText, pdfPath, userId) |
| **clauses** | Cláusulas base (clauseCode, clauseText, contractTypes, resume) |
| **contract_templates** | Plantillas de construcción (clauseCodes por contractType) |
| **contract_templates_laboral** | Plantillas laborales |
| **contract_archetypes** | Estado OBL/REC/COND/OPC por tipo construcción |
| **contract_archetypes_laboral** | Estado por tipo laboral |
| **quick_contract_sections** | Secciones del contrato rápido |
| **quick_contract_clauses** | Cláusulas del contrato rápido |
| **quick_contract_form_fields** | Campos del wizard de contrato rápido |
| **quick_contract_variables** | Variables del contrato rápido |

### Relaciones principales

- **User** 1:1 **UserPlan**
- **User** 1:N **Contract** (contracts.userId)
- **User** 1:N **ownedOrganizations**
- **User** N:M **Organization** (vía OrganizationUser)
- **Organization** 1:N **OrganizationUser**
- **Contract** usa **Clause**, **ContractTemplate** / **ContractTemplateLaboral**

---

## 7. Motor de contratos

### Flujo /contracts/generate

```
Frontend (formulario)
    ↓
POST /contracts/generate (Authorization: Bearer <token>)
    ↓
authenticateUser → ensureUserPlan → planGuardContracts
    ↓
contract.controller (generateContract)
    ↓
contractAssembler.service.assembleContract()
    - template.service (ContractTemplate / ContractTemplateLaboral)
    - prisma.clause.findMany
    - Reemplazo de variables {{var}}
    ↓
contractText (markdown)
    ↓
pdf.service.generateFromHtml()
    - pdf.service (Puppeteer) o pdfPlaywright.service (Playwright si USE_PLAYWRIGHT=true)
    - contractTemplate.html
    - contractText → HTML → PDF buffer
    ↓
prisma.contract.create
    ↓
Response: PDF + X-Contract-Id
```

### Flujo /quick-contract/generate

```
Frontend (wizard)
    ↓
POST /quick-contract/generate (Authorization: Bearer <token>)
    ↓
authenticateUser → ensureUserPlan → planGuardQuickContract
    ↓
quickContract.controller (generateQuickContract)
    ↓
quickContract.service.assembleQuickContract()
    - QuickContractSection, QuickContractClause
    - Variables calculadas (monto_letras, anticipo, etc.)
    ↓
pdf.service.generateFromHtml()
    ↓
prisma.contract.create (contractType: 'quick_contract')
    ↓
Response: PDF + X-Contract-Id
```

---

## 8. Sistema de autenticación

### Flujo

1. **Login/Register:** Frontend usa `supabase.auth.signInWithPassword` o `signUp`.
2. **Sesión:** Supabase mantiene `session.access_token` en cliente.
3. **Peticiones API:** Frontend añade `Authorization: Bearer ${session.access_token}`.
4. **Backend:** `authenticateUser` llama `supabase.auth.getUser(token)` con `SUPABASE_SERVICE_ROLE_KEY`.
5. **Request:** Se asigna `req.user = data.user` (id, email, etc.).

### Variables de entorno

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

---

## 9. Sistema multiempresa

### Modelos

- **Organization:** id, name, ownerId, planType, createdAt
- **OrganizationUser:** organizationId, userId, role, createdAt

### Roles

- **owner:** Creador de la organización.
- **member:** Usuario agregado (por implementar más lógica).

### Límites de organizaciones por plan

- FREE: 1
- PLUS: 2
- PREMIUM: 3
- ENTERPRISE: ilimitado (tratado como 999)

### Estado actual

- Tablas creadas.
- Módulo `organizations` con `createOrganization` y `getOrganizationsForUser`.
- Rutas definidas: POST `/organizations`, GET `/organizations/me`.
- **Nota:** Las rutas de organizations no están registradas en `app.ts` (falta `app.use('/organizations', organizationRoutes)`).
- Middleware `organization.middleware` existe pero no se usa en rutas de contratos.
- Los contratos siguen asociados a `userId`, no a `organizationId`.

---

## 10. APIs disponibles

### Rutas registradas en app.ts

| Base | Endpoints |
|------|-----------|
| **/contracts** | GET /, POST /preview, POST /generate |
| **/quick-contract** | GET /form, POST /preview, POST /generate |
| **/legal** | GET /options, GET /variables |
| **/user** | GET /plan |

### Rutas definidas pero no registradas

| Base | Endpoints |
|------|-----------|
| **/organizations** | POST /, GET /me |

### Detalle por endpoint

| Método | Ruta | Auth | Middlewares | Controller |
|--------|------|------|-------------|------------|
| GET | /health | No | — | — |
| GET | /contracts | Sí | authenticateUser, attachOrganizationId, ensureUserPlan | listContracts (por `organizationId`) |
| POST | /contracts/preview | Sí | + planGuardContracts | previewContract |
| POST | /contracts/generate | Sí | + planGuardContracts | generateContract |
| GET | /quick-contract/form | No | — | getQuickContractForm |
| POST | /quick-contract/preview | Sí | authenticateUser, ensureUserPlan, planGuardQuickContract | previewQuickContract |
| POST | /quick-contract/generate | Sí | idem | generateQuickContract |
| GET | /legal/options | Sí | authenticateUser, ensureUserPlan, planGuardContracts | getLegalOptions |
| GET | /legal/variables | No | — | getLegalVariables |
| GET | /user/plan | Sí | authenticateUser, ensureUserPlan | getUserPlan |

---

## 11. Frontend

### Estructura de páginas

| Ruta | Protegida | Propósito |
|------|-----------|-----------|
| / | No | Landing |
| /login | No | Login |
| /register | No | Registro |
| /dashboard | Sí | Dashboard, opciones rápidas |
| /quick-contract | Sí | Wizard contrato rápido |
| /contract-builder | Sí | Constructor avanzado |
| /contracts | Sí | Historial de contratos |
| /config | Sí | Configuración (placeholder) |

### Hooks

- **useUser:** Estado de sesión (`supabase.auth.getUser`, `onAuthStateChange`).
- **useUserPlan:** Plan del usuario (`GET /user/plan`).

### API Client

- **apiFetch(path, options):** Fetch contra `NEXT_PUBLIC_API_URL` con `Authorization: Bearer <token>`.
- No lanza excepción por defecto; los componentes deben revisar `res.ok`.

### Supabase Client

- `createBrowserClient` con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

---

## 12. Flujo completo del usuario

1. **Login:** `/login` → Supabase Auth → sesión guardada → redirección a dashboard.
2. **Dashboard:** Accesos a contrato rápido, avanzado y laboral. Dashboard bloquea/deshabilita según plan.
3. **Generar contrato:**
   - **Rápido:** `/quick-contract` → wizard → POST /quick-contract/generate → PDF.
   - **Avanzado:** `/contract-builder` → tipo, cláusulas, datos → POST /contracts/generate → PDF.
4. **Descargar PDF:** La API devuelve el PDF; el frontend crea un blob y dispara la descarga.

---

## 13. Estado actual del proyecto

### Funcional

- Autenticación con Supabase.
- Sistema de planes (FREE, PLUS, PREMIUM) con restricciones.
- Contratos: construcción, laborales, rápido.
- Generación de PDF (Puppeteer / Playwright).
- Motor legal con cláusulas dinámicas.
- Vista previa de contratos.
- Listado e historial de contratos.
- Bloqueo en dashboard según plan.
- Manejo de errores 403 con mensajes por plan.
- Estructura multiempresa (modelos, módulo, rutas) definida.

### Parcialmente implementado

- **Organizations:** Rutas y lógica creadas, no montadas en `app.ts`.

---

## 14. Limitaciones actuales

### Contratos ligados a userId

- Los contratos se guardan con `userId` en `contracts.user_id`.
- No existe `organizationId` en la tabla `contracts`.
- Los contratos no se filtran ni agrupan por organización.

### Organizations no expuestas

- Las rutas de organizations no están registradas en `app.ts`.
- Los endpoints POST /organizations y GET /organizations/me no son accesibles hasta registrar las rutas.

### Organization middleware

- Existe pero no se usa en rutas de contratos.
- `req.organizationId` no se usa para filtrar ni asociar contratos.

---

*Documento generado para referencia técnica del sistema TUVIA.*
