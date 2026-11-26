# TUVIA — Documento Técnico Maestro

**Documento técnico de referencia integral**  
**Última actualización:** Marzo 2026  
**Objetivo:** Que cualquier desarrollador o IA (ej. ChatGPT) comprenda por completo el funcionamiento, arquitectura, flujos, estructura del repositorio, APIs, frontend, backend, bases de datos, sistema de generación de contratos, integración (Supabase, GitHub, Render), flujo del usuario, variables de entorno, infraestructura, estado actual y mejoras recomendadas.

---

## Índice

1. [Resumen del sistema](#1-resumen-del-sistema)
2. [Arquitectura general](#2-arquitectura-general)
3. [Estructura del repositorio](#3-estructura-del-repositorio)
4. [Infraestructura y despliegue](#4-infraestructura-y-despliegue)
5. [Variables de entorno](#5-variables-de-entorno)
6. [Base de datos](#6-base-de-datos)
7. [Sistema de usuarios y planes](#7-sistema-de-usuarios-y-planes)
8. [Sistema de pagos (actual)](#8-sistema-de-pagos-actual)
9. [Backend — Arquitectura y módulos](#9-backend--arquitectura-y-módulos)
10. [APIs y endpoints](#10-apis-y-endpoints)
11. [Sistema de generación de contratos](#11-sistema-de-generación-de-contratos)
12. [Diagrama de flujo — Generación de contratos](#12-diagrama-de-flujo--generación-de-contratos)
13. [Frontend](#13-frontend)
14. [Autenticación](#14-autenticación)
15. [Sistema multiempresa (organizations)](#15-sistema-multiempresa-organizations)
16. [Integración Supabase](#16-integración-supabase)
17. [Integración GitHub y Render](#17-integración-github-y-render)
18. [Flujo completo del usuario](#18-flujo-completo-del-usuario)
19. [Estado actual del proyecto](#19-estado-actual-del-proyecto)
20. [Limitaciones actuales](#20-limitaciones-actuales)
21. [Mejoras recomendadas](#21-mejoras-recomendadas)

---

## 1. Resumen del sistema

### ¿Qué es TUVIA?

**TUVIA** es un SaaS para generación de contratos de construcción y laborales (México). Permite a usuarios autenticados crear contratos mediante plantillas o selección dinámica de cláusulas, con generación de PDF.

### Propósito

- Reducir el tiempo de creación de contratos de obra (precio alzado, administración, remodelación, etc.).
- Ofrecer contratos laborales (indefinido, capacitación).
- Proporcionar un contrato rápido guiado (wizard de 3 pasos).
- Gestionar planes SaaS (FREE, PLUS, PREMIUM) con límites y restricciones por categoría.

### Stack tecnológico

| Componente       | Tecnología                |
|------------------|---------------------------|
| Autenticación    | Supabase Auth             |
| Backend          | Node.js + Express         |
| ORM              | Prisma                    |
| Base de datos    | PostgreSQL (Supabase)     |
| Frontend         | Next.js (App Router)      |
| PDF              | Puppeteer / Playwright    |
| Despliegue       | Render                    |

---

## 2. Arquitectura general

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           USUARIO (Browser)                              │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  FRONTEND (Next.js)                                                      │
│  - Host: Render (tuvia.onrender.com)                                     │
│  - Supabase Auth (login/register)                                        │
│  - apiFetch() → NEXT_PUBLIC_API_URL + Bearer token                       │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  BACKEND (Express)                                                       │
│  - Host: Render (tuvia-api.onrender.com)                                  │
│  - authenticateUser → ensureUserPlan → planGuard → Controller            │
│  - contracts, quick-contract, legal, user                                │
└─────────────────────────────────────────────────────────────────────────┘
           │                                    │
           ▼                                    ▼
┌──────────────────────┐            ┌──────────────────────────────────────┐
│  Supabase Auth       │            │  PostgreSQL (Supabase)                  │
│  - JWT validation    │            │  - User, UserPlan, Contract, Clause   │
│  - getUser(token)    │            │  - Organization, OrganizationUser   │
└──────────────────────┘            └──────────────────────────────────────┘
```

---

## 3. Estructura del repositorio

```
gen-cont/
├── backend/                    # API Express
│   ├── prisma/
│   │   ├── schema.prisma      # Modelos de BD
│   │   ├── seed.ts
│   │   ├── seedTemplates.ts
│   │   ├── seedClauses.ts
│   │   └── seedQuickContract.ts
│   ├── scripts/               # Importación de datos (cláusulas, plantillas)
│   ├── src/
│   │   ├── app.ts             # Entry point Express
│   │   ├── core/              # Infraestructura compartida
│   │   │   ├── auth/
│   │   │   ├── db/
│   │   │   ├── plans/
│   │   │   └── organizations/
│   │   ├── modules/           # Módulos de dominio
│   │   │   ├── contracts/
│   │   │   ├── quick-contract/
│   │   │   ├── legal/
│   │   │   ├── pdf/
│   │   │   ├── user/
│   │   │   └── organizations/
│   │   ├── services/          # Servicios globales (ai.service, etc.)
│   │   ├── templates/         # HTML para PDF
│   │   └── types/
│   ├── .env.example
│   └── package.json
│
├── frontend/                  # Next.js App Router
│   ├── app/
│   │   ├── page.tsx           # Landing
│   │   ├── login/
│   │   ├── register/
│   │   └── (app)/             # Rutas protegidas
│   │       ├── layout.tsx     # Sidebar + Topbar + useUser
│   │       ├── dashboard/
│   │       ├── quick-contract/
│   │       ├── contract-builder/
│   │       ├── contracts/
│   │       └── config/
│   ├── components/
│   ├── hooks/                 # useUser, useUserPlan
│   ├── lib/                   # api.ts, supabaseClient.ts
│   ├── .env.local.example
│   └── package.json
│
├── data/                      # CSVs para importar cláusulas
├── docs/                      # Documentación
│   ├── TUVIA_SYSTEM_STATE.md
│   └── TUVIA_TECHNICAL_MASTER.md (este archivo)
│
└── README.md
```

---

## 4. Infraestructura y despliegue

| Componente   | Proveedor | URL típica                       |
|-------------|-----------|-----------------------------------|
| Frontend    | Render    | https://tuvia.onrender.com        |
| Backend     | Render    | https://tuvia-api.onrender.com    |
| Base de datos | Supabase | Conexión vía DATABASE_URL         |
| Auth        | Supabase  | Supabase Auth                     |
| Control de versiones | GitHub | Repositorio del proyecto         |

### CORS

- Orígenes permitidos: `localhost:3000`, `localhost:3001`, `tuvia.onrender.com`

---

## 5. Variables de entorno

### Backend (`.env`)

| Variable                  | Descripción                                  | Obligatorio |
|---------------------------|----------------------------------------------|-------------|
| `DATABASE_URL`            | URL de PostgreSQL (Supabase pooler)          | Sí          |
| `DIRECT_URL`              | URL directa PostgreSQL (migraciones Prisma)  | Sí          |
| `SUPABASE_URL`            | URL del proyecto Supabase                    | Sí          |
| `SUPABASE_SERVICE_ROLE_KEY` | Service Role Key (validación JWT)          | Sí          |
| `PORT`                    | Puerto del servidor (default: 10000)         | No          |
| `OPENAI_API_KEY`          | Para mejora de redacción (opcional)          | No          |
| `USE_PLAYWRIGHT`          | `true` para usar Playwright en vez de Puppeteer | No      |

### Frontend (`.env.local`)

| Variable                     | Descripción                          | Obligatorio |
|------------------------------|--------------------------------------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL`   | URL del proyecto Supabase            | Sí          |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon/Public Key de Supabase     | Sí          |
| `NEXT_PUBLIC_API_URL`        | URL del backend (producción: tuvia-api.onrender.com) | Sí |

---

## 6. Base de datos

### Modelos principales (Prisma)

| Modelo                  | Propósito                                                                 |
|-------------------------|----------------------------------------------------------------------------|
| **User**                | Usuario (id = Supabase auth UUID, email, name)                              |
| **UserPlan**            | Plan SaaS por usuario (planType, contractsUsed, contractsLimit)           |
| **Contract**            | Contratos generados (contractType, formData, contractText, pdfPath, userId)|
| **Clause**              | Cláusulas base (clauseCode, clauseText, contractTypes, resume)             |
| **ClauseVariable**      | Variables de cláusulas de obra                                             |
| **ClauseVariableLaboral** | Variables de cláusulas laborales                                        |
| **ContractArchetype**   | Estado OBL/REC/COND/OPC por tipo construcción                             |
| **ContractArchetypeLaboral** | Estado por tipo laboral                                              |
| **ContractTemplate**    | Plantillas construcción (contractType → clauseCodes)                      |
| **ContractTemplateLaboral** | Plantillas laborales                                                  |
| **QuickContractSection**| Secciones del contrato rápido                                             |
| **QuickContractClause** | Cláusulas del contrato rápido                                             |
| **QuickContractFormField** | Campos del wizard                                                     |
| **QuickContractVariable** | Variables del contrato rápido                                          |
| **Organization**        | Organizaciones (name, ownerId, planType)                                   |
| **OrganizationUser**    | Membresía usuario–organización (organizationId, userId, role)             |

### Relaciones clave

- `User` 1:1 `UserPlan`
- `User` 1:N `Contract` (contracts.userId)
- `User` 1:N `ownedOrganizations`
- `User` N:M `Organization` vía `OrganizationUser`
- `Contract` no tiene `organizationId`; solo `userId`

### Enum PlanType

- `FREE`, `PLUS`, `PREMIUM`

---

## 7. Sistema de usuarios y planes

### Estructura de usuario

- **User.id** = UUID de Supabase Auth (mismo id en auth.users y en User de Prisma)
- **User.email**, **User.name** (opcional)
- **UserPlan** se crea automáticamente en el primer acceso autenticado si no existe (plan FREE)

### Planes

| Plan    | Categorías permitidas              | Límite quick |
|---------|------------------------------------|--------------|
| FREE    | quick, laboral                     | 3/mes        |
| PLUS    | quick, laboral, obra               | Ilimitado    |
| PREMIUM | quick, laboral, obra, advanced     | Ilimitado    |

### Categorías de contrato

- **quick**   → `quick_contract`
- **laboral** → `laboral_indefinido`, `laboral_capacitacion`
- **obra**    → `precio_alzado`, `administracion`, `remodelacion`, `obra_parcial`, `servicios_tecnicos`
- **advanced** → Constructor con `selected_clause_codes`

### Límite quick (FREE)

- Se cuentan contratos `contractType = 'quick_contract'` del mes actual.
- Si `count >= 3` → 403: "Free plan allows 3 contracts per month".

---

## 8. Sistema de pagos (actual)

**No hay integración de pagos.** Los planes se gestionan manualmente:

- Los planes se asignan vía base de datos (tabla `user_plans`, campo `plan_type`).
- No existe Stripe, PayPal ni otra pasarela conectada.
- Para cambiar plan: actualizar `planType` en `user_plans` directamente (o vía script/migración).

**Recomendación:** Integrar Stripe (o similar) para suscripciones y upgrades automáticos.

---

## 9. Backend — Arquitectura y módulos

### Core

- **auth/auth.middleware.ts** — `authenticateUser`: valida JWT con Supabase, asigna `req.user`
- **db/prisma.ts** — Cliente Prisma singleton
- **plans/ensureUserPlan.ts** — Asegura que exista UserPlan (crea FREE si falta)
- **plans/planGuard.ts** — `planGuardContracts`, `planGuardQuickContract`: valida categoría y límites
- **plans/plan.service.ts** — Lógica central de planes
- **organizations/organization.middleware.ts** — Lee `organizationId` de header/query → `req.organizationId` (no usado en contratos actualmente)

### Módulos

| Módulo          | Propósito                                                              |
|-----------------|-----------------------------------------------------------------------|
| contracts       | Contratos avanzados (obra + laborales), plantillas, cláusulas dinámicas|
| quick-contract  | Contrato rápido wizard                                                 |
| legal           | Motor legal: cláusulas disponibles, variables                          |
| pdf             | Generación PDF (Puppeteer o Playwright)                                |
| user            | GET /user/plan                                                         |
| organizations   | Crear/listar organizaciones (rutas no montadas en app.ts)              |

---

## 10. APIs y endpoints

### Rutas registradas en `app.ts`

| Método | Ruta                      | Auth | Descripción                    |
|--------|---------------------------|------|--------------------------------|
| GET    | /health                  | No   | Health check                   |
| GET    | /contracts               | Sí + org | Lista contratos de la organización |
| POST   | /contracts/preview       | Sí   | Vista previa (texto JSON)      |
| POST   | /contracts/generate      | Sí   | Genera PDF                     |
| GET    | /quick-contract/form     | No   | Formulario del wizard          |
| POST   | /quick-contract/preview  | Sí   | Vista previa quick             |
| POST   | /quick-contract/generate | Sí   | Genera PDF quick               |
| GET    | /legal/options           | Sí   | Cláusulas por tipo (OBL/REC/COND/OPC) |
| GET    | /legal/variables         | No   | Variables de una cláusula       |
| GET    | /user/plan               | Sí   | Plan del usuario               |

### Rutas definidas pero NO registradas

| Método | Ruta                  | Controller                   |
|--------|-----------------------|-----------------------------|
| POST   | /organizations        | createOrganization          |
| GET    | /organizations/me     | getMyOrganizations          |

### Detalle de payloads

**POST /contracts/generate**  
```json
{
  "contract_type": "precio_alzado",
  "data": {
    "nombre_cliente": "...",
    "nombre_contratista": "...",
    "direccion_obra": "...",
    "monto_contrato": "...",
    ...
  },
  "selected_clause_codes": ["PAG-001", "PLA-001"]
}
```

**POST /quick-contract/generate**  
- Body similar: `contract_type`, `data`, según `quick_contract_form_fields`

**Respuesta /contracts/generate y /quick-contract/generate**
- `Content-Type: application/pdf`
- `Content-Disposition: attachment; filename="CO-YYYY-NNNN.pdf"`
- `X-Contract-Id`: identificador del contrato

---

## 11. Sistema de generación de contratos

### Flujo contracts

1. Controller valida `contract_type` y campos requeridos.
2. `contractAssemblerService.assembleContract(contractType, data, options)`:
   - Obtiene plantilla (ContractTemplate o ContractTemplateLaboral) o usa `selected_clause_codes`.
   - Carga cláusulas desde BD.
   - Reemplaza variables `{{var}}` con valores de `data`.
3. `pdfService.generateFromHtml(contractText)`:
   - Convierte markdown → HTML (títulos ##, párrafos).
   - Inyecta en `contractTemplate.html`.
   - Usa Puppeteer (o Playwright si `USE_PLAYWRIGHT=true`) para generar PDF.
4. Guarda PDF en disco (`generated-contracts/CO-YYYY-NNNN.pdf`).
5. Crea registro en `contracts` con `userId`.
6. Retorna buffer PDF + headers.

### Flujo quick-contract

1. `quickContract.service.assembleQuickContract()`:
   - Carga secciones y cláusulas desde `QuickContractSection`, `QuickContractClause`.
   - Calcula variables (ej. `monto_letras`, `anticipo`).
2. Mismo pipeline PDF.
3. `contractType = 'quick_contract'`.

### Tipos de contrato soportados

- Obra: `precio_alzado`, `administracion`, `remodelacion`, `obra_parcial`, `servicios_tecnicos`
- Laboral: `laboral_indefinido`, `laboral_capacitacion`

---

## 12. Diagrama de flujo — Generación de contratos

```
┌──────────────────────────────────────────────────────────────────────────┐
│                         GENERACIÓN DE CONTRATO                            │
└──────────────────────────────────────────────────────────────────────────┘

  [Usuario]                     [Frontend]                    [Backend]
      │                              │                              │
      │  Completa formulario         │                              │
      │ ─────────────────────────>   │                              │
      │                              │  POST /contracts/generate     │
      │                              │  Authorization: Bearer ...   │
      │                              │ ─────────────────────────>   │
      │                              │                              │
      │                              │                    authenticateUser
      │                              │                              │
      │                              │                    ensureUserPlan
      │                              │                              │
      │                              │                    planGuardContracts
      │                              │                              │
      │                              │                    generateContract()
      │                              │                              │
      │                              │                    contractAssembler
      │                              │                    .assembleContract()
      │                              │                              │
      │                              │                    ┌─────────┴─────────┐
      │                              │                    │ Template / Clauses │
      │                              │                    │ Reemplazo {{var}}  │
      │                              │                    └─────────┬─────────┘
      │                              │                              │
      │                              │                    pdfService
      │                              │                    .generateFromHtml()
      │                              │                              │
      │                              │                    ┌─────────┴─────────┐
      │                              │                    │ HTML → Puppeteer/ │
      │                              │                    │ Playwright → PDF   │
      │                              │                    └─────────┬─────────┘
      │                              │                              │
      │                              │                    prisma.contract.create
      │                              │                              │
      │                              │  PDF + X-Contract-Id          │
      │                              │ <─────────────────────────   │
      │                              │                              │
      │  Descarga PDF                │                              │
      │ <─────────────────────────   │                              │
      │                              │                              │
```

### Versión Mermaid (para diagramas)

```mermaid
flowchart TD
    A[Usuario completa formulario] --> B[Frontend: POST /contracts/generate]
    B --> C[authenticateUser]
    C --> D[ensureUserPlan]
    D --> E[planGuardContracts]
    E --> F[generateContract]
    F --> G[contractAssembler.assembleContract]
    G --> H[Carga plantilla o cláusulas]
    H --> I[Reemplaza variables {{var}}]
    I --> J[pdfService.generateFromHtml]
    J --> K[Puppeteer/Playwright → PDF]
    K --> L[prisma.contract.create]
    L --> M[Response: PDF + X-Contract-Id]
    M --> N[Frontend: descarga PDF]
```

---

## 13. Frontend

### Estructura de páginas

| Ruta             | Protegida | Descripción              |
|------------------|-----------|--------------------------|
| /                | No        | Landing                  |
| /login           | No        | Login                    |
| /register        | No        | Registro                 |
| /dashboard       | Sí        | Opciones rápidas         |
| /quick-contract  | Sí        | Wizard contrato rápido   |
| /contract-builder| Sí        | Constructor avanzado     |
| /contracts       | Sí        | Historial de contratos   |
| /config          | Sí        | Configuración (placeholder)|

### Layout protegido

- `(app)/layout.tsx`: Sidebar, Topbar, `useUser`
- Redirige a `/login` si no hay usuario

### Hooks

- **useUser**: `supabase.auth.getUser()`, `onAuthStateChange`
- **useUserPlan**: `GET /user/plan` para plan actual

### Cliente API

- `apiFetch(path, options)` en `lib/api.ts`
- Base URL: `NEXT_PUBLIC_API_URL`
- Añade `Authorization: Bearer ${session.access_token}` automáticamente

---

## 14. Autenticación

1. Login/Register vía Supabase Auth (`signInWithPassword`, `signUp`).
2. Sesión: `session.access_token` en cliente.
3. Peticiones API: `Authorization: Bearer <token>`.
4. Backend: `supabase.auth.getUser(token)` con `SUPABASE_SERVICE_ROLE_KEY`.
5. `req.user` = usuario de Supabase.

---

## 15. Sistema multiempresa (organizations)

### Modelos

- **Organization**: id, name, ownerId, planType
- **OrganizationUser**: organizationId, userId, role (owner/member)

### Límites por plan

- FREE: 1 organización
- PLUS: 2
- PREMIUM: 3
- ENTERPRISE: ilimitado (999)

### Estado actual

- Tablas y modelo creados.
- Módulo `organizations` con `createOrganization`, `getMyOrganizations`.
- **Rutas NO montadas** en `app.ts`.
- Contratos siguen ligados a `userId`; no hay `organizationId` en `contracts`.

---

## 16. Integración Supabase

- **Auth**: Login, registro, JWT.
- **PostgreSQL**: Base de datos (vía DATABASE_URL).
- **Storage**: Disponible; uso limitado en la implementación actual.

---

## 17. Integración GitHub y Render

- **GitHub**: Código fuente y versionado.
- **Render**: Web Services para frontend y backend. Deploy automático al push (si configurado).
- **CORS**: Incluye `tuvia.onrender.com` como origen permitido.

---

## 18. Flujo completo del usuario

1. **Registro/Login** → Supabase Auth → sesión.
2. **Dashboard** → Opciones según plan (bloqueadas si no cumple).
3. **Contrato rápido** → Wizard 3 pasos → POST /quick-contract/generate → PDF.
4. **Contrato avanzado** → Tipo, cláusulas, datos → POST /contracts/generate → PDF.
5. **Mis contratos** → GET /contracts → Listado.
6. **Descarga PDF** → La API devuelve el PDF; frontend dispara descarga con blob.

---

## 19. Estado actual del proyecto

### Funcional

- Autenticación Supabase
- Sistema de planes (FREE, PLUS, PREMIUM) con restricciones
- Contratos: construcción, laborales, rápido
- Generación PDF (Puppeteer/Playwright)
- Motor legal con cláusulas dinámicas
- Vista previa de contratos
- Historial de contratos
- Bloqueo en dashboard según plan
- Manejo de errores 403 con mensajes

### Parcialmente implementado

- **Organizations**: Rutas y servicios listos; rutas no montadas en `app.ts`.

### No implementado

- Pasarela de pagos
- Asociación contratos ↔ organizationId

---

## 20. Limitaciones actuales

1. **Contratos ligados a `userId`**: No existe `organizationId` en `contracts`.
2. **Organizations no expuestas**: Rutas no registradas en `app.ts`.
3. **Organization middleware** no usado en rutas de contratos.
4. **Pagos**: Planes asignados manualmente en BD.

---

## 21. Mejoras recomendadas

1. **Registrar rutas de organizations** en `app.ts`:
   ```ts
   import { organizationRoutes } from './modules/organizations/routes/organizations.routes';
   app.use('/organizations', organizationRoutes);
   ```

2. **Integrar pagos**: Stripe (o similar) para suscripciones y upgrades.

3. **Vincular contratos a organizaciones**: Añadir `organizationId` a `contracts` y filtrar por organización donde aplique.

4. **Usar organization.middleware** en rutas de contratos cuando el usuario trabaje en contexto de organización.

5. **Añadir `DIRECT_URL`** en `.env.example` del backend si Prisma lo requiere para migraciones.

6. **Health check** más completo: verificar conexión a BD y Supabase.

7. **Logging estructurado**: Reemplazar `console.log` por un logger (ej. Pino).

8. **Tests**: Unitarios para `plan.service`, `contractAssembler`; e2e para flujos principales.

---

*Documento técnico maestro TUVIA. Uso interno y para onboarding de desarrolladores/IA.*
