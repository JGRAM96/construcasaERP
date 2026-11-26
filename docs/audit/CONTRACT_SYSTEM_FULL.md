# Sistema de contratos — Auditoría técnica completa

**Alcance:** flujo HTTP → ensamblado → PDF → Supabase → Prisma `Contract`, relaciones y riesgos.  
**Código base:** `backend/src/modules/contracts/`, `backend/src/modules/pdf/services/pdf.service.ts`.

---

## 1. Endpoints

| Método | Ruta | Middlewares típicos | Handler |
|--------|------|---------------------|---------|
| `POST` | `/contracts/generate` | `authenticateUser`, `ensureUserPlan`, `planGuardContracts` | `generateContract` |
| `POST` | `/contracts/bulk` | `authenticateUser`, `attachOrganizationId`, `ensureUserPlan`, `planGuardContracts` | `generateBulkContracts` |
| `GET` | `/contracts` | `authenticateUser`, `attachOrganizationId`, `ensureUserPlan` | `listContracts` (filtro `organizationId`) |
| `GET` | `/contracts/:id/download?workerId=` | `authenticateUser`, `attachOrganizationId`, `ensureUserPlan` | `downloadContractPdf` |

**Notas:**

- **`POST /contracts/preview`** — mismo cuerpo que `generate`, devuelve JSON `{ contractText }` sin PDF (no listado en el pedido del usuario pero es parte del mismo módulo).
- **`GET /contracts/:id/download`** — `id` puede ser UUID interno o `contractId` legible (`CO-YYYY-NNNN`). Requiere `workerId` en query; valida `organizationId` + pertenencia del contrato al trabajador; responde **302** a la URL pública del PDF en Supabase.

---

## 2. Servicios involucrados

### 2.1 `contracts.service.ts`

- **`generateSequentialContractId()`** — IDs `CO-{año}-{secuencial 4 dígitos}`.
- **`uploadContractPdfToStorage`** — bucket Supabase `contracts`, ruta `{pathPrefix}/{fileName}.pdf`, `upsert: true`, devuelve URL pública.
- **`generateUploadAndPersistBulkLaborContracts`** — bucle por trabajador: PDF laboral → subida `contracts/{organizationId}/{workerId}/{contractId}.pdf` → `prisma.contract.create` en transacción.
- Utilidades: ZIP (`buildContractsZipBuffer`), nombres de archivo seguros (`sanitizeContractDownloadFileName`).

### 2.2 `contractAssembler.service.ts`

- **`assembleContract(contractType, formData, options?)`** — motor principal:
  - Carga plantilla por tipo (`ContractTemplate` vs `ContractTemplateLaboral` vía `template.service`).
  - Obtiene cláusulas desde BD, ordena por secciones, sustituye `{{variables}}`.
  - Devuelve `{ contractText, clauseCount }`. El texto es **markdown básico** (`##` títulos) listo para el pipeline PDF.

### 2.3 `pdf.service.ts`

- **`generateFromHtml(contractText)`** — ruta “contrato estándar”: markdown → HTML embebido en `templates/contractTemplate.html` → Puppeteer por defecto, o **Playwright** si `USE_PLAYWRIGHT=true`.
- **`generatePdfFromHtml(html)`** — HTML completo (usado también por recibos).
- **`generateSingleLaborContractPdf(contractText, { rawHtml? })`** — un contrato laboral; si `rawHtml: true` no aplica conversión markdown (plantillas custom HTML).
- **`generateBulkContractsFromTexts`** — varios textos en un solo PDF (page breaks).

**Duplicidad conceptual:** `generateFromHtml` y `generateSingleLaborContractPdf` comparten plantilla `contractTemplate.html` y lógica similar; la segunda fuerza siempre plantilla + cuerpo único.

---

## 3. Flujo: HTML → PDF → Supabase → DB

### 3.1 `POST /contracts/generate`

1. Valida `contract_type` contra lista fija (`contract.controller.ts`: `VALID_CONTRACT_TYPES`).
2. Valida campos requeridos: modo **plantilla fija** (`REQUIRED_FIELDS_BY_TYPE`) o modo **cláusulas seleccionadas** (`selected_clause_codes` → variables extraídas de textos de cláusulas con regex `\{\{(.*?)\}\}`).
3. `contractAssemblerService.assembleContract` → `contractText` (string largo).
4. `pdfService.generateFromHtml(contractText)` → buffer PDF.
5. `pathPrefix = organizationId ?? userId`; subida `uploadContractPdfToStorage({ pathPrefix, fileName: contractId + '.pdf' })`.
6. `prisma.contract.create` con `contractId`, `contractType`, `formData` (= `data` del body), `contractText`, `pdfPath` (URL pública), `userId`, `organizationId`, `workerId`, `projectId` opcionales.
7. Respuesta: **binario PDF** + headers `X-Contract-Id`, `X-Pdf-Url`, `X-Pdf-Path`.

### 3.2 `POST /contracts/bulk`

1. Requiere organización; body: `payrollId`, y `workers[]` **o** `workerIds[]` + `contractType` opcional; opcional `templateId` (plantilla custom por org).
2. Carga nómina + ítems de trabajadores seleccionados; construye `BulkLaborPreparedRow[]`:
   - Con **`templateId`**: HTML desde `ContractTemplateCustom` + `replaceVariables` / `buildVariableMap`.
   - Sin template: `assembleContract` por tipo laboral (`laboral_*` solamente en bucle).
3. `generateUploadAndPersistBulkLaborContracts` — un `Contract` por trabajador, PDF en `contracts/{orgId}/{workerId}/{contractId}.pdf`.
4. Respuesta: PDF único o ZIP (`?zip=true`); metadatos en header `X-Contracts-Json` (base64).

### 3.3 `GET /contracts`

- Lista contratos donde **`userId` = usuario autenticado** (no filtra por organización en el query actual).

### 3.4 `GET /contracts/:id/download`

- Busca contrato por `id` o `contractId`, `organizationId` y `workerId` (query); redirige al `pdfPath`.

---

## 4. Modelo `Contract` (conceptual)

| Campo | Rol |
|-------|-----|
| `contractId` | Identificador legible único (`CO-2026-0001`). |
| `contractType` | Tipo lógico: construcción (`precio_alzado`, …) o laboral (`laboral_indefinido`, …) o `custom_template` en bulk. |
| `formData` | JSON: copia de los datos de formulario / mapa de variables usado para generar (y auditoría). |
| `contractText` | Texto completo ensamblado (o HTML en flujos raw) persistido para trazabilidad y posible re-PDF. |
| `pdfPath` | URL pública en Supabase Storage (bucket `contracts`). |
| `userId` | Usuario que generó. |
| `organizationId` | Organización (puede ser null en edge cases del generate simple). |
| `workerId` | Trabajador asociado (opcional en generate manual). |
| `projectId` | Obra asociada (opcional). |

### Relación con Worker y Project

- **FK opcionales:** `workerId` → `Worker`, `projectId` → `Project`.
- En **bulk desde nómina**, siempre se rellenan `workerId`, `projectId` (proyecto de la nómina), `organizationId`.
- **Listado** (`GET /contracts`) no usa org; puede mostrar contratos de otro contexto si el mismo `userId` generó en varias orgs (inconsistencia de producto).

---

## 5. Conceptos clave

### 5.1 `contractType`

String discriminator: define qué fila de `ContractTemplate` / `ContractTemplateLaboral` usar y qué cláusulas se cargan. Validado en controlador contra listas estáticas; desincronización posible si se añaden tipos en BD y no en `VALID_CONTRACT_TYPES`.

### 5.2 `formData`

- En **generate** simple: objeto `data` del body (strings).
- En **bulk**: mezcla de variables resueltas (`buildVariableMap`), metadatos `payrollId`, `projectName`, `source: 'payroll_bulk'`, etc.

### 5.3 `contractText`

- Resultado del ensamblador: texto con markdown (`##`, saltos de línea) **o** HTML completo si `rawHtml` en PDF laboral/custom.
- Se guarda en BD para historial; el PDF es derivado en el momento de generación.

---

## 6. Duplicidades e inconsistencias detectadas

| Área | Observación |
|------|-------------|
| **Motor PDF** | Puppeteer vs Playwright según env; dos caminos de render deben mantenerse en paralelo. |
| **Lista de contratos** | Filtra por `userId` solamente; el resto del sistema es multi-organización → posible lista incompleta o mezcla no deseada según expectativa de negocio. |
| **Generate simple** | `organizationId` puede faltar (solo warning en log); contrato sin org en DB. |
| **Bulk vs generate** | Bulk usa `generateSingleLaborContractPdf` + `rawHtml`; generate usa `generateFromHtml` sin flag raw salvo contenido idéntico — convención unificada en `contractTemplate.html`. |
| **Variables** | Regex `{{...}}` en cláusulas vs mapas fijos en `REQUIRED_FIELDS_BY_TYPE` — dos fuentes de verdad para “campos obligatorios”. |
| **Logs** | `contract.controller` y preview con `console.log` extensos en producción. |

---

## 7. Dependencias frágiles

- **Archivo** `templates/contractTemplate.html` — debe contener `{{CONTRACT_CONTENT}}`.
- **Bucket** Supabase `contracts` — permisos y políticas públicas para URLs.
- **Prisma** — migraciones alineadas con campos JSON (`formData`).
- **Plan / planGuard** — denegación de generate si plan no incluye contratos (lógica en `planGuardContracts`).

---

*Documento generado como auditoría del estado del repositorio; validar rutas exactas tras refactors.*
