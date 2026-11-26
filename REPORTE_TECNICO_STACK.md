# Reporte Técnico — Stack del Proyecto TUVIA

**Constructor de Contratos de Obra México**  
Fecha de análisis: Marzo 2026

---

## 1. ESTRUCTURA GENERAL DEL PROYECTO

### Carpetas principales

| Carpeta | Contenido | Propósito |
|---------|-----------|-----------|
| **`frontend/`** | Aplicación Next.js 15 | Interfaz de usuario, páginas, componentes UI, estilos Tailwind |
| **`src/`** | Backend Express (TypeScript) | API REST, controllers, services, rutas |
| **`prisma/`** | ORM y migraciones | Schema de BD, seeds, migraciones PostgreSQL |
| **`scripts/`** | Scripts de importación | Importan datos legales y plantillas desde CSV |
| **`data/`** | Archivos CSV | Cláusulas, variables, arquetipos, plantillas quick-contract |
| **`generated-contracts/`** | PDFs generados | Carpeta creada en runtime; guarda los PDFs en disco |

### Propósito de cada carpeta

- **`frontend/`**: App React con Next.js 15, App Router, Tailwind, Lucide icons. Puerto 3001 en desarrollo. Landing, login, registro, dashboard, flujos de contrato rápido y avanzado.
- **`src/`**: API Express en puerto 3000. Controllers para contratos, legal y quick-contract. Servicios para ensamblado, PDF, motor legal.
- **`prisma/`**: Modelos (Contract, User, Clause, etc.), migraciones y seed. Conexión a PostgreSQL vía `DATABASE_URL`.
- **`scripts/`**: `importLegalData.ts` (cláusulas, variables, arquetipos) e `importQuickContract.ts` (plantillas quick-contract). Se ejecutan con `npm run import:legal` e `import:quick`.
- **`data/`**: CSV de cláusulas, variables, arquetipos, secciones y campos del formulario quick-contract.

---

## 2. FRONTEND

### Stack

- **Framework**: Next.js 15
- **React**: 19
- **Router**: App Router (no Pages Router)
- **Estilos**: Tailwind CSS
- **Iconos**: Lucide React

### Rutas y archivos

| Ruta | Archivo exacto |
|------|----------------|
| `/` (Landing) | `frontend/app/page.tsx` |
| `/login` | `frontend/app/login/page.tsx` |
| `/register` | `frontend/app/register/page.tsx` |
| `/dashboard` | `frontend/app/(app)/dashboard/page.tsx` |
| `/quick-contract` | `frontend/app/(app)/quick-contract/page.tsx` |
| `/contract-builder` | `frontend/app/(app)/contract-builder/page.tsx` |
| `/contracts` | `frontend/app/(app)/contracts/page.tsx` |
| `/config` | `frontend/app/(app)/config/page.tsx` |

### Layouts

- **`frontend/app/layout.tsx`**: Layout raíz, fuente Inter, `bg-tuvia-light`
- **`frontend/app/(app)/layout.tsx`**: Layout con Sidebar y Topbar para rutas bajo `(app)`

### Configuración

- **Next.js**: `frontend/next.config.ts`
- **Tailwind**: `frontend/tailwind.config.ts` (colores TUVIA)
- **Utilidades**: `frontend/lib/utils.ts` (cn, clsx, tailwind-merge)

---

## 3. BACKEND

### Tipo de backend

**B) Servidor Express independiente**

El backend NO usa API Routes de Next.js. Es un servidor Express separado en `src/`.

### Punto de entrada

- **`src/app.ts`**: Express app, monta rutas, CORS para `http://localhost:3001`
- No existe `server.ts` ni `index.ts` como entrada; el entry es `app.ts`
- **Comando**: `npm run dev` → `ts-node-dev src/app.ts`
- **Build**: `npm run build` → `tsc` → `dist/app.js`

### Estructura de archivos

| Tipo | Ubicación | Archivos |
|------|-----------|----------|
| **Controllers** | `src/controllers/` | `contract.controller.ts`, `legal.controller.ts`, `quickContract.controller.ts` |
| **Routes** | `src/routes/` | `contract.routes.ts`, `legal.routes.ts`, `quickContract.routes.ts` |
| **Services** | `src/services/` | `contractAssembler.service.ts`, `quickContract.service.ts`, `legalEngine.service.ts`, `pdf.service.ts`, `template.service.ts`, `clause.service.ts`, `ai.service.ts` |
| **Lib** | `src/lib/` | `prisma.ts` (cliente Prisma) |

---

## 4. MOTOR DE CONTRATOS

### Servicios principales

| Servicio | Archivo | Función |
|----------|---------|---------|
| **Contract Assembler** | `src/services/contractAssembler.service.ts` | Ensambla el contrato final: cláusulas + reemplazo de variables `{{var}}` según tipo de contrato y datos del formulario |
| **Quick Contract Service** | `src/services/quickContract.service.ts` | Flujo simplificado: formulario por pasos, plantillas propias (`QuickContractSection`, `QuickContractClause`), variables calculadas (anticipo, monto en letras, etc.) |
| **Legal Engine** | `src/services/legalEngine.service.ts` | Cláusulas dinámicas según `contractType` y `clientType`; estados OBL/REC/COND/OPC según `ContractArchetype` |

### Flujo de generación

1. **Contrato avanzado** (`/contract-builder`):  
   Frontend → `POST /contracts/preview` o `POST /contracts/generate` → `contractAssemblerService.assembleContract()` → `pdfService.generateFromHtml()` → PDF

2. **Contrato rápido** (`/quick-contract`):  
   Frontend → `POST /quick-contract/preview` o `POST /quick-contract/generate` → `quickContractService.assembleQuickContract()` → `pdfService.generateFromHtml()` → PDF

3. **Cláusulas**: `legalEngineService.getAvailableClauses()` alimenta el builder; las cláusulas se seleccionan en el frontend y se pasan como `selected_clause_codes`.

---

## 5. BASE DE DATOS

### Conexión

- **Prisma** con PostgreSQL
- **Variable**: `DATABASE_URL` en `.env`

### Modelos en `prisma/schema.prisma`

| Modelo | Propósito |
|--------|-----------|
| **User** | `id`, `email`, `name`, `createdAt`, `updatedAt`. Relación opcional con `Contract[]`. **No se usa actualmente** |
| **Contract** | `contractId`, `contractType`, `formData`, `contractText`, `pdfPath`, `userId` (opcional) |
| **Clause** | Cláusulas legales (código, categoría, título, texto, `contractTypes`, `typeSat`) |
| **ClauseVariable** | Variables usadas en cláusulas |
| **ContractArchetype** | Estados OBL/REC/COND/OPC por tipo de contrato |
| **ContractTemplate** | Plantillas por tipo (clauseCodes) |
| **QuickContractSection** | Secciones del contrato rápido |
| **QuickContractClause** | Cláusulas del contrato rápido |
| **QuickContractVariable** | Variables del contrato rápido |
| **QuickContractFormField** | Campos del formulario quick-contract (label, type, step, etc.) |

### Estado de `User` y `userId`

- `User` existe en el schema pero no se utiliza.
- `Contract.userId` existe pero los controllers no lo asignan; los contratos se crean sin usuario.

---

## 6. GENERACIÓN DE PDF

### Librería

- **Puppeteer** (`puppeteer` en `package.json`)

### Flujo

1. Carga plantilla: `src/templates/contractTemplate.html`
2. Reemplaza `{{CONTRACT_CONTENT}}` con el HTML generado del texto del contrato
3. Puppeteer genera PDF en A4, márgenes 2.5 cm
4. Retorna `Buffer`

### Almacenamiento

- **En disco**: `generated-contracts/{contractId}.pdf` (carpeta en raíz del proyecto)
- **En memoria**: También se envía el buffer por la respuesta HTTP
- La ruta local se guarda en `Contract.pdfPath`

---

## 7. SISTEMA DE AUTENTICACIÓN

### Estado actual

**Ninguno**

- No Supabase
- No JWT
- No sesiones
- No middleware de auth
- Login y Register son pantallas que redirigen a `/dashboard` sin validación
- Los contratos se listan todos; no hay filtro por usuario

---

## 8. ENDPOINTS EXISTENTES

**Base URL**: `http://localhost:3000`

### Health

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/health` | Health check |

### Contratos (`/contracts`)

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/contracts` | Lista todos los contratos (sin filtro por usuario) |
| POST | `/contracts/preview` | Vista previa en texto (JSON) |
| POST | `/contracts/generate` | Genera PDF y lo devuelve |

**Body** (preview/generate):
```json
{
  "contract_type": "precio_alzado|administracion|remodelacion|...",
  "data": { "nombre_cliente": "...", ... },
  "selected_clause_codes": ["DEC-001", "OBJ-001", ...]
}
```

### Legal (`/legal`)

| Método | Endpoint | Query | Descripción |
|--------|----------|-------|-------------|
| GET | `/legal/options` | `contractType`, `clientType` | Cláusulas disponibles (OBL/REC/COND/OPC) |
| GET | `/legal/variables` | `clauseCode` | Variables de una cláusula |

### Quick Contract (`/quick-contract`)

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/quick-contract/form` | Campos del formulario por paso |
| POST | `/quick-contract/preview` | Vista previa en texto |
| POST | `/quick-contract/generate` | Genera PDF |

**Body** (preview/generate):
```json
{ "data": { "nombre_cliente": "...", "monto_contrato": "...", ... } }
```

---

## 9. CONCLUSIÓN

### Arquitectura

- **Backend separado del frontend**: Express en `src/` (puerto 3000) vs Next.js en `frontend/` (puerto 3001).
- **Monorepo**: Dos proyectos (backend y frontend) en el mismo repositorio.
- **Base de datos**: PostgreSQL con Prisma; modelo `User` y `Contract.userId` ya preparados pero sin uso.

### Integración de Supabase Auth

1. **Reemplazar login/register**:  
   Sustituir el flujo actual de login/register por Supabase Auth (`signInWithPassword`, `signUp`, etc.).

2. **Middleware de autenticación en backend**:  
   Añadir middleware que valide el JWT de Supabase en las rutas protegidas. Supabase emite JWTs; validarlos con la clave pública o usando el SDK.

3. **Filtrar contratos por usuario**:  
   En `listContracts` y al crear contratos, asociar `userId` según el usuario autenticado (por ejemplo desde Supabase `auth.getUser()` o un `user_id` en el JWT).

4. **Frontend**:  
   Usar `@supabase/supabase-js` y `@supabase/ssr` para sesión en Next.js. Las páginas protegidas pueden verificar el usuario antes de mostrar contenido o llamar al backend.

5. **Sincronización User ↔ Supabase**:  
   Opción A: Mantener `User` en Prisma y sincronizar con Supabase (por webhook o al login).  
   Opción B: Usar solo Supabase Auth y guardar en `Contract` el `id` de usuario de Supabase en lugar de una FK a Prisma.

6. **Sin tocar el motor de contratos**:  
   `contractAssemblerService`, `quickContract.service`, `pdf.service` y la generación de PDF pueden seguir igual; los cambios se limitan a auth y asociación de contratos a usuarios.

---

*Fin del reporte*
