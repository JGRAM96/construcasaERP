# Análisis de rutas del sistema de archivos (Backend)

**Fecha:** 7 de marzo de 2026  
**Objetivo:** Detectar rutas frágiles que puedan fallar en producción (Render).  
**Alcance:** `__dirname`, `path.resolve`, `path.join`, `process.cwd` en backend.  
**No se ha modificado código; solo análisis.**

---

## Resumen ejecutivo

| Archivo | Riesgo | Producción |
|---------|--------|------------|
| importSystemData.ts | **Alto** | NO |
| pdf.service.ts | **Alto** | NO |
| pdfPlaywright.service.ts | **Alto** | NO |
| contract.controller.ts | Medio | Parcial |
| quickContract.controller.ts | Medio | Parcial |
| importLegalData.ts | Medio | N/A (CLI) |
| importLaborContracts.ts | Medio | N/A (CLI) |
| importQuickContract.ts | Medio | N/A (CLI) |
| prisma/importMaterials.ts | Medio | N/A (CLI) |
| bootstrapSystem.ts | - | Indirecto (usa importSystemData) |

---

## 1. CSV Seed System

### FILE: `backend/src/system/seeds/importSystemData.ts`

**CURRENT PATH**
```ts
const DATA_DIR = path.resolve(__dirname, "../../../../data");
// Uso: path.join(DATA_DIR, "clauses.csv"), etc.
```

**LÓGICA ACTUAL**
- `__dirname` = directorio del archivo actual
- **Dev (ts-node):** `__dirname` = `backend/src/system/seeds` → `../../../../` = `backend/` → `backend/data`
- **Compilado (dist):** `__dirname` = `backend/dist/system/seeds` → `../../../../` = `backend/` → `backend/data`
- **Bootstrap en arranque:** Carga dinámicamente `./seeds/importSystemData`; el módulo compilado está en `dist/system/seeds/importSystemData.js`

**RISK LEVEL:** **Alto**

**PRODUCTION SAFE:** **NO**

**RAZÓN**
1. **Dependencia de `__dirname`:** En entorno compilado, `__dirname` apunta a `dist/system/seeds`. La ruta `../../../../data` asume que `data/` está en `backend/data`. Si el proyecto tiene `data/` en la raíz del repo (p. ej. `gen-cont/data`), la ruta falla.
2. **Inconsistencia con otros scripts:** `importLaborContracts` y `prisma/importMaterials` usan `../../data` (repo root). `importSystemData` usa `../../../../data` (backend root). Rutas distintas para el mismo recurso.
3. **Render:** Si el deploy solo incluye `backend/` como raíz y `data/` está en `backend/data`, funcionaría. Si `data/` está fuera de `backend/`, falla. La estructura típica de monorepo tiene `data/` en la raíz; en ese caso falla.

**RECOMMENDED FIX**
```ts
const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
// O si data está siempre en la raíz del backend:
// path.join(process.cwd(), 'data')
```
- Usar `process.cwd()` (directorio de trabajo al arrancar = raíz del servicio).
- Permitir override con `DATA_DIR` para flexibilidad.
- Asegurar que `data/` se incluya en el artefacto de deploy de Render.

---

## 2. Bootstrap Database System

### FILE: `backend/src/system/bootstrapSystem.ts`

**CURRENT PATH**
- No usa rutas de archivos directamente.
- Llama a `import("./seeds/importSystemData")`, que sí usa rutas.

**RISK LEVEL:** Bajo (indirecto)

**PRODUCTION SAFE:** Depende de importSystemData (ver arriba).

**RECOMMENDED FIX**
- Ninguno directo; corregir importSystemData resuelve el problema.

---

## 3. PDF Generation

### FILE: `backend/src/modules/pdf/services/pdf.service.ts`

**CURRENT PATH**
```ts
const TEMPLATES_DIR = path.join(process.cwd(), 'src', 'templates');
const templatePath = path.join(TEMPLATES_DIR, 'contractTemplate.html');
```

**LÓGICA ACTUAL**
- `process.cwd()` = directorio de trabajo del proceso (donde se ejecutó `node dist/app.js`).
- **Dev:** `ts-node src/app.ts` → cwd = `backend/` → `backend/src/templates/contractTemplate.html`.
- **Producción:** `node dist/app.js` → cwd = raíz del servicio (típicamente `backend/`) → `backend/src/templates/contractTemplate.html`.

**RISK LEVEL:** **Alto**

**PRODUCTION SAFE:** **NO**

**RAZÓN**
1. **`src/` en producción:** El build (`tsc`) solo compila `.ts` a `.js`; no copia `.html`. Los templates están en `src/templates/`. Si el deploy de Render incluye todo el repo (incl. `src/`), funciona. Si solo se despliega `dist/`, `node_modules/`, `package.json`, entonces `src/templates/` no existe y falla.
2. **Render típico:** Muchos deploys copian solo lo necesario. Si `src/` no está en el artefacto, `process.cwd()/src/templates` no existe.
3. **No usa `__dirname`:** Es estable en cuanto a cwd, pero depende de que `src/templates` exista en runtime.

**RECOMMENDED FIX**
```ts
// Opción A: Copiar templates a dist en el build
// Añadir en package.json build: "cp -r src/templates dist/templates" (o similar)
const TEMPLATES_DIR = path.join(process.cwd(), 'dist', 'templates');

// Opción B: Usar __dirname relativo al .js compilado (más robusto)
const TEMPLATES_DIR = path.join(__dirname, '..', '..', '..', 'templates');
// Desde dist/modules/pdf/services/ → dist/templates (requiere copiar templates a dist/)

// Opción C (recomendada): Variable de entorno + fallback
const TEMPLATES_DIR = process.env.TEMPLATES_DIR ?? path.join(process.cwd(), 'templates');
// Y asegurar en build que templates/ esté en la raíz del deploy
```
- Añadir paso de build que copie `src/templates/` a `dist/templates/` o a la raíz del deploy.
- Usar `path.join(__dirname, '..', '..', '..', 'templates')` si los templates se copian junto a `dist/modules/pdf/services/` (ajustar niveles según estructura).

---

### FILE: `backend/src/modules/pdf/services/pdfPlaywright.service.ts`

**CURRENT PATH**
```ts
const TEMPLATES_DIR = path.join(process.cwd(), 'src', 'templates');
const templatePath = path.join(TEMPLATES_DIR, 'contractTemplate.html');
```

**LÓGICA ACTUAL**
- Idéntica a pdf.service.ts.

**RISK LEVEL:** **Alto**

**PRODUCTION SAFE:** **NO**

**RECOMMENDED FIX**
- La misma que para pdf.service.ts.

---

## 4. HTML Template Loading

### FILE: `backend/src/templates/contractTemplate.html`

**NOTA:** Este archivo no contiene lógica de rutas; es el recurso que se carga. La carga la hacen pdf.service.ts y pdfPlaywright.service.ts (ver sección 3).

**UBICACIÓN FÍSICA**
- `backend/src/templates/contractTemplate.html`

**PRODUCTION SAFE:** Depende de que el template exista en la ruta que usan los servicios PDF (ver arriba).

---

## 5. Otros archivos con rutas

### FILE: `backend/src/modules/contracts/controllers/contract.controller.ts`

**CURRENT PATH**
```ts
const GENERATED_CONTRACTS_DIR = path.join(process.cwd(), 'generated-contracts');
const localPath = path.join(GENERATED_CONTRACTS_DIR, localFilename);
```

**LÓGICA ACTUAL**
- `process.cwd()/generated-contracts` para guardar PDFs generados.
- Se crea con `fs.mkdirSync(..., { recursive: true })` si no existe.

**RISK LEVEL:** Medio

**PRODUCTION SAFE:** Parcial (SÍ para la ruta, NO para persistencia)

**RAZÓN**
1. **Ruta:** `process.cwd()` es estable; el directorio se crea si no existe. La lógica de path es correcta.
2. **Persistencia:** En Render el filesystem puede ser efímero; los PDFs guardados pueden perderse entre deploys o reinicios. Es un tema de arquitectura, no de path.

**RECOMMENDED FIX**
- Para la ruta: aceptable; opcionalmente usar `process.env.GENERATED_CONTRACTS_DIR`.
- Para producción: considerar Supabase Storage u otro almacenamiento persistente en lugar de disco local.

---

### FILE: `backend/src/modules/quick-contract/controllers/quickContract.controller.ts`

**CURRENT PATH**
```ts
const GENERATED_CONTRACTS_DIR = path.join(process.cwd(), 'generated-contracts');
const localPath = path.join(GENERATED_CONTRACTS_DIR, `${contractId}.pdf`);
```

**LÓGICA ACTUAL**
- Idéntica a contract.controller.ts.

**RISK LEVEL:** Medio

**PRODUCTION SAFE:** Parcial (mismo análisis que contract.controller.ts)

**RECOMMENDED FIX**
- Igual que contract.controller.ts.

---

### FILE: `backend/scripts/importLegalData.ts`

**CURRENT PATH**
```ts
const DATA_DIR = path.join(__dirname, '..', 'data');
```

**LÓGICA ACTUAL**
- `__dirname` = `backend/scripts` → `../` = `backend/` → `backend/data`.
- Script CLI; se ejecuta con `npx ts-node scripts/importLegalData.ts`.

**RISK LEVEL:** Medio

**PRODUCTION SAFE:** N/A (script CLI, no se ejecuta en el servidor)

**RAZÓN**
- Espera `backend/data`. Si `data/` está en la raíz del repo, falla.
- Solo se usa en desarrollo o en jobs manuales.

**RECOMMENDED FIX**
```ts
const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
```

---

### FILE: `backend/scripts/importLaborContracts.ts`

**CURRENT PATH**
```ts
const DATA_DIR = path.resolve(__dirname, "..", "..", "data");
```

**LÓGICA ACTUAL**
- `__dirname` = `backend/scripts` → `../../` = raíz del repo (parent de backend) → `repo_root/data`.
- Asume estructura `repo/backend/scripts/` y `repo/data/`.

**RISK LEVEL:** Medio

**PRODUCTION SAFE:** N/A (script CLI)

**RECOMMENDED FIX**
```ts
const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
// O path.join(process.cwd(), '..', 'data') si se ejecuta desde backend/
```

---

### FILE: `backend/scripts/importQuickContract.ts`

**CURRENT PATH**
```ts
const DATA_DIR = path.join(__dirname, '..', 'data');
```

**LÓGICA ACTUAL**
- `__dirname` = `backend/scripts` → `../` = `backend/` → `backend/data`.

**RISK LEVEL:** Medio

**PRODUCTION SAFE:** N/A (script CLI)

**RECOMMENDED FIX**
```ts
const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
```

---

### FILE: `backend/prisma/importMaterials.ts`

**CURRENT PATH**
```ts
const CSV_PATH = path.resolve(__dirname, '..', '..', 'data', 'materials.csv');
```

**LÓGICA ACTUAL**
- `__dirname` = `backend/prisma` → `../../` = raíz del repo → `repo_root/data/materials.csv`.

**RISK LEVEL:** Medio

**PRODUCTION SAFE:** N/A (script CLI)

**RECOMMENDED FIX**
```ts
const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
const CSV_PATH = path.join(DATA_DIR, 'materials.csv');
```

---

## Tabla resumen por entorno

| Archivo | Local dev | Render (dist) | Compilado dist |
|---------|-----------|---------------|----------------|
| importSystemData.ts | ✅ si data en backend/ | ❌ si data fuera de backend | ❌ mismo riesgo |
| pdf.service.ts | ✅ | ❌ si src/ no en deploy | ❌ |
| pdfPlaywright.service.ts | ✅ | ❌ si src/ no en deploy | ❌ |
| contract.controller.ts | ✅ | ✅ (path ok; disco efímero) | ✅ |
| quickContract.controller.ts | ✅ | ✅ (path ok; disco efímero) | ✅ |
| importLegalData.ts | ⚠️ según estructura | N/A | N/A |
| importLaborContracts.ts | ⚠️ según estructura | N/A | N/A |
| importQuickContract.ts | ⚠️ según estructura | N/A | N/A |
| prisma/importMaterials.ts | ⚠️ según estructura | N/A | N/A |

---

## Recomendaciones generales

1. **Unificar convención de rutas:** Usar `process.cwd()` + subcarpeta o `DATA_DIR`/`TEMPLATES_DIR` por variable de entorno.
2. **Incluir assets en el build:** Añadir paso que copie `src/templates/` y `data/` al artefacto de deploy.
3. **Variables de entorno:** Definir `DATA_DIR`, `TEMPLATES_DIR`, `GENERATED_CONTRACTS_DIR` para override en Render.
4. **Verificar estructura en Render:** Confirmar qué carpetas se despliegan y ajustar rutas o build en consecuencia.
5. **Documentar estructura esperada:** Indicar en README o docs que `data/` y `src/templates/` deben existir en la raíz del servicio en producción.

---

*Documento de análisis; no se ha modificado código.*
