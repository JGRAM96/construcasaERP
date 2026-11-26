# Reporte de Entorno de Desarrollo — TUVIA

**Fecha:** 17 de marzo de 2026  
**Proyecto:** TUVIA (CRM de obra) — Fullstack Node.js, Supabase, Prisma  
**Sistema:** Windows 10

---

## 1. VERIFICACIÓN DE HERRAMIENTAS

| Herramienta | Estado | Versión | Compatibilidad |
|-------------|--------|---------|----------------|
| **Node.js** | ❌ No encontrado | — | Requerido |
| **npm** | ❌ No encontrado | — | Requerido |
| **npx** | ❌ No encontrado | — | Requerido (incluido con npm) |
| **Git** | ❌ No encontrado en PATH | — | Requerido |
| **Prisma CLI** | ⏸️ No verificable | — | Depende de npm |

### Diagnóstico

- **Node.js, npm, npx**: No están instalados o no están en el PATH del sistema. PowerShell no reconoce estos comandos.
- **Git**: Tampoco se encuentra en PATH. El repositorio existe (hay `.git`), por lo que Git pudo haberse usado desde otra terminal o IDE.
- **Prisma**: Se instala como devDependency del backend; no se puede verificar sin Node/npm.

### Rutas verificadas (sin resultado)

- `C:\Program Files\nodejs\node.exe` — No existe
- `C:\Program Files\Git\cmd\git.exe` — No existe
- `where.exe node` — Sin resultados
- Variables de entorno PATH — Sin entradas obvias de Node o Git

---

## 2. VALIDACIÓN DE VERSIONES

| Requisito | Estado |
|-----------|--------|
| Node >= 18 (ideal LTS) | ❌ No verificable — Node no instalado |
| npm compatible | ❌ No verificable |
| Prisma funcionando | ❌ No verificable |

**Recomendación de versiones (2025):**

- **Node.js LTS:** v22.x (Jod) o v24.x (Krypton) — https://nodejs.org
- **npm:** Se instala con Node (v10+)
- **Prisma:** ^5.22.0 (definido en `backend/package.json`)

---

## 3. INSTALACIÓN AUTOMÁTICA (SI FALTA ALGO)

### Node.js (incluye npm y npx)

**Opción recomendada — Instalador oficial MSI:**

1. Descargar: https://nodejs.org/en/download/
2. Elegir **Windows Installer (.msi)** — LTS (v22 o v24)
3. Ejecutar el instalador
4. Marcar la opción **"Add to PATH"**
5. Reiniciar PowerShell/terminal después de instalar

**Verificación post-instalación (PowerShell):**

```powershell
node --version   # Debe mostrar v22.x o v24.x
npm --version   # Debe mostrar 10.x o superior
npx --version   # Debe mostrar versión
```

### Git

1. Descargar: https://git-scm.com/download/win
2. Ejecutar el instalador
3. Opción recomendada: **"Git from the command line and also from 3rd-party software"**
4. Reiniciar la terminal

**Verificación:**

```powershell
git --version
```

### Notas

- No se usa Docker ni WSL según tus requisitos.
- Tras instalar Node y Git, cerrar y reabrir Cursor/VS Code para que reconozca el PATH actualizado.

---

## 4. PREPARACIÓN DEL PROYECTO

### Estructura actual

```
tuvia/
├── backend/          # API Express + Prisma
│   ├── package.json
│   ├── prisma/
│   └── src/
├── frontend/         # Next.js 15
│   ├── package.json
│   └── ...
├── data/             # CSVs para seeds
└── docs/
```

- **node_modules**: ❌ No existen en `backend/` ni en `frontend/`
- **package.json en raíz**: No hay; backend y frontend son proyectos independientes.

### Comandos a ejecutar (después de instalar Node)

**Backend:**

```powershell
cd "c:\Repo Git\tuvia\backend"
npm install
npx prisma generate
npx prisma migrate status
```

**Frontend:**

```powershell
cd "c:\Repo Git\tuvia\frontend"
npm install
```

### Validaciones esperadas

- `backend/node_modules` y `frontend/node_modules` creados
- `npx prisma generate` genera el cliente Prisma
- `npx prisma migrate status` requiere `DATABASE_URL` y `DIRECT_DATABASE_URL` válidos en `.env`

---

## 5. VALIDACIÓN DE VARIABLES DE ENTORNO

### Backend (`backend/.env`)

| Variable | Requerida | Estado |
|----------|-----------|--------|
| `DATABASE_URL` | Sí | ❌ Archivo `.env` no existe |
| `DIRECT_DATABASE_URL` | Sí | ❌ Archivo `.env` no existe |
| `SUPABASE_URL` | Sí | ❌ Archivo `.env` no existe |
| `SUPABASE_SERVICE_ROLE_KEY` | Sí | ❌ Archivo `.env` no existe |
| `PORT` | Opcional (default 3000) | — |
| `OPENAI_API_KEY` | Opcional | — |

**Acción:** Crear `backend/.env` a partir de `backend/.env.example`:

```powershell
Copy-Item "c:\Repo Git\tuvia\backend\.env.example" "c:\Repo Git\tuvia\backend\.env"
# Luego editar .env y reemplazar con valores reales de tu proyecto Supabase
```

**Valores reales (NO inventar):**

- `DATABASE_URL`: Supabase → Settings → Database → Connection pooling (puerto 6543)
- `DIRECT_DATABASE_URL`: Supabase → Settings → Database → Direct connection (puerto 5432)
- `SUPABASE_URL`: `https://xxxxx.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase → Settings → API → `service_role` (secret)

### Frontend (`frontend/.env.local`)

| Variable | Requerida | Estado |
|----------|-----------|--------|
| `NEXT_PUBLIC_SUPABASE_URL` | Sí | ❌ Archivo `.env.local` no existe |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sí | ❌ Archivo `.env.local` no existe |
| `NEXT_PUBLIC_API_URL` | Sí (para API) | ❌ Archivo `.env.local` no existe |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Opcional | — |

**Acción:** Crear `frontend/.env.local`:

```powershell
Copy-Item "c:\Repo Git\tuvia\frontend\.env.local.example" "c:\Repo Git\tuvia\frontend\.env.local"
# Editar y agregar valores reales
```

**Para desarrollo local:**

- `NEXT_PUBLIC_API_URL=http://localhost:3000` (backend en puerto 3000)

---

## 6. VALIDACIÓN DE STORAGE LOCAL

| Carpeta | Existe | Uso |
|---------|--------|-----|
| `/storage` | No | — |
| `/uploads` | No | — |
| `/data` | Sí | 12 archivos CSV (clauses, materials, templates, etc.) |

**Storage de archivos:** El proyecto usa **Supabase Storage** (no almacenamiento local). Los PDFs de contratos, estimaciones y documentos se suben a buckets de Supabase. No se requieren carpetas locales de uploads.

**Carpeta `data/`:** Existe y contiene CSVs para seeds. Rutas confirmadas:

- `data/archetypes.csv`
- `data/clauses.csv`, `data/clauses_laboral.csv`
- `data/contract_archetypes_laboral.csv`, `data/contract_templates_laboral.csv`
- `data/contract_template_clauses.csv`, `data/contract_template_sections.csv`, `data/contract_template_variables.csv`
- `data/materials.csv`
- `data/quick_contract_form.csv`
- `data/variables.csv`, `data/clause_variables_laboral.csv`

**Permisos:** No se detectaron problemas de lectura/escritura en `data/`.

---

## 7. PRUEBA DE EJECUCIÓN

**No ejecutada** — Node.js no está instalado.

### Comandos para probar (tras instalar Node y configurar .env)

**Terminal 1 — Backend:**

```powershell
cd "c:\Repo Git\tuvia\backend"
npm run dev
```

Esperado: servidor en `http://localhost:3000` (o el `PORT` configurado).

**Terminal 2 — Frontend:**

```powershell
cd "c:\Repo Git\tuvia\frontend"
npm run dev
```

Esperado: Next.js en `http://localhost:3001` (Next.js usa 3001 si 3000 está ocupado).

### Posibles errores

1. **Prisma:** Si `DATABASE_URL` es inválido o la DB no es accesible, fallará al arrancar.
2. **Supabase:** Si `SUPABASE_URL` o `SUPABASE_SERVICE_ROLE_KEY` son incorrectos, fallará la autenticación.
3. **Puppeteer/Playwright:** El build instala Chrome; en Windows suele funcionar sin pasos extra.

---

## 8. REPORTE FINAL

### ✅ Lo que está correcto

| Ítem | Estado |
|------|--------|
| Estructura del proyecto (backend/frontend separados) | OK |
| `package.json` en backend y frontend | OK |
| Prisma schema con `DATABASE_URL` y `directUrl` | OK |
| Archivos `.env.example` y `.env.local.example` | OK |
| Carpeta `data/` con CSVs | OK |
| Documentación (DEVELOPMENT_WORKFLOW, MIGRATIONS, DEPLOYMENT) | OK |
| Uso de Supabase Storage (sin uploads locales) | OK |

### ⚠️ Lo que falta o puede fallar

| Ítem | Acción |
|------|--------|
| Node.js no instalado | Instalar desde nodejs.org (LTS) |
| Git no en PATH | Instalar desde git-scm.com |
| `backend/.env` no existe | Copiar `.env.example` → `.env` y configurar |
| `frontend/.env.local` no existe | Copiar `.env.local.example` → `.env.local` y configurar |
| `node_modules` no existen | Ejecutar `npm install` en backend y frontend |
| Prisma Client no generado | Ejecutar `npx prisma generate` en backend |
| Migraciones no verificadas | Ejecutar `npx prisma migrate status` (requiere .env con DB) |

### ❌ Errores críticos

| Error | Impacto |
|-------|---------|
| Node.js no disponible | No se puede ejecutar npm, npx, ni el proyecto |
| `.env` faltante en backend | Backend no arranca (DB, Supabase) |
| `.env.local` faltante en frontend | Frontend no conecta a API ni Supabase |

---

## Pasos concretos para dejar todo funcionando

### Paso 1: Instalar Node.js

1. Ir a https://nodejs.org/en/download/
2. Descargar **LTS** (Windows Installer .msi)
3. Instalar con "Add to PATH" activado
4. Cerrar y reabrir PowerShell/Cursor

### Paso 2: Instalar Git (si no está)

1. Ir a https://git-scm.com/download/win
2. Instalar con opción de línea de comandos
3. Reiniciar terminal

### Paso 3: Configurar variables de entorno

```powershell
# Backend
Copy-Item "c:\Repo Git\tuvia\backend\.env.example" "c:\Repo Git\tuvia\backend\.env"
# Editar backend\.env con tus credenciales de Supabase

# Frontend
Copy-Item "c:\Repo Git\tuvia\frontend\.env.local.example" "c:\Repo Git\tuvia\frontend\.env.local"
# Editar frontend\.env.local con:
#   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY
#   NEXT_PUBLIC_API_URL=http://localhost:3000
```

### Paso 4: Instalar dependencias y generar Prisma

```powershell
cd "c:\Repo Git\tuvia\backend"
npm install
npx prisma generate
npx prisma migrate status
```

```powershell
cd "c:\Repo Git\tuvia\frontend"
npm install
```

### Paso 5: Ejecutar el proyecto

```powershell
# Terminal 1
cd "c:\Repo Git\tuvia\backend"
npm run dev

# Terminal 2
cd "c:\Repo Git\tuvia\frontend"
npm run dev
```

### Paso 6: Verificar

- Backend: `http://localhost:3000/health` (si existe endpoint)
- Frontend: `http://localhost:3001`

---

**Nota:** Este reporte se generó sin poder ejecutar Node/npm. Tras instalar Node.js y completar los pasos, conviene volver a ejecutar las verificaciones y actualizar este documento si hay cambios.
