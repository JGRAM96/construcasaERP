# TUVIA — Contract System (Technical Documentation)

## Overview

The contract system supports multiple contract types, template-based assembly from clauses, custom DOCX templates, and bulk labor contract generation. PDF output uses Playwright or Puppeteer.

---

## Contract Types

### Obra (Construction)

| Type | Description |
|------|--------------|
| precio_alzado | Precio alzado (lump sum) |
| administracion | Administración de obra |
| remodelacion | Remodelación |
| obra_parcial | Obra parcial |
| servicios_tecnicos | Servicios técnicos |
| destajista | Destajista |
| subcontratista | Subcontratista |

**Template source:** `ContractTemplate` → `clauseCodes` → `Clause` (via `ContractArchetype` mapping)

### Laboral (Labor)

| Type | Description |
|------|--------------|
| laboral_indefinido | Tiempo indefinido |
| laboral_capacitacion | Capacitación inicial |
| laboral_determinado | Tiempo determinado |
| laboral_prueba | Período de prueba |
| laboral_temporada | Temporada |
| laboral_obra | Por obra determinada |

**Template source:** `ContractTemplateLaboral` → `clauseCodes` → `ContractArchetypeLaboral` → `Clause` (laboral clauses)

---

## Template System

### 1. Built-in Templates (Clause Assembly)

**Models:**
- `ContractTemplate` — obra types: `templateName`, `contractType`, `clauseCodes[]`
- `ContractTemplateLaboral` — labor types: same structure
- `Clause` — `clauseCode`, `category`, `title`, `clauseText`, `contractTypes[]`
- `ContractArchetype` — maps `clauseCode` to obra contract types (precioAlzado, administracion, etc.)
- `ContractArchetypeLaboral` — maps `clauseCode` + `contractType` to labor status

**Flow (contractAssembler.service.ts):**
1. `getTemplateByContractType(contractType)` → `ContractTemplate` or `ContractTemplateLaboral`
2. Fetch clauses by `clauseCodes` from template
3. Order by template clause order
4. Group by category prefix (DEC, OBJ, PAG, PLA, etc.)
5. Replace `{{variable}}` with `formData` values
6. Assemble sections with roman numerals (I. DECLARACIONES, II. OBJETO Y ALCANCE, …)
7. Append signature block

**Section mapping (SECTION_MAP):** DEC, OBJ, PAG, PLA, OBL, TAD, RES, GAR, PEN, SYT, PI, CONF, SOL, DIS, FIR

### 2. Custom Templates (DOCX → HTML)

**Model:** `ContractTemplateCustom` — `organizationId`, **`type`** (`contract` \| `receipt`), `name`, **`html` (fuente canónica)**, **`variables` (JSON array obligatorio en API)**, **`version`** (incrementa en cada `PATCH`).

**Flow:**
1. `POST /contracts/templates/upload` — DOCX en base64
2. `mammoth.convertToHtml({ buffer })` → **HTML canónico** persistido
3. `parseTemplateVariables(html)` → lista de placeholders `{{variable}}`
4. Cliente: vista previa HTML + edición de lista de variables; opcional edición avanzada del HTML
5. `POST /contracts/templates` — `{ name, html, variables, type? }` (creación, `version = 1`; `type` por defecto `contract`)
6. `GET /contracts/templates?type=contract|receipt|all` — listado filtrado (sin query: solo `contract` por compatibilidad)
7. `GET/PATCH /contracts/templates/:id` — lectura y actualización (`version++`; `PATCH` puede incluir `type`)

**PDF / motor:** Si `templateId` apunta a plantilla custom **de tipo `contract`**, la generación masiva usa `replaceVariables` sobre `html` y **`generateSingleLaborContractPdf(..., { rawHtml: true })`** — sin pasar por el ensamblador de cláusulas. Las plantillas `receipt` no se usan en esos flujos hasta integrar un consumidor específico.

**Usage:** When generating, if `templateId` (custom) is provided, use `ContractTemplateCustom.html` instead of clause assembly.

### 3. Dynamic Clause Selection

**Option:** `selected_clause_codes?: string[]` in request body

- Bypasses template; uses only the listed clause codes
- Clauses fetched and ordered by `selected_clause_codes` order
- Variables extracted from clause text

---

## Variable System

### Pattern

- **Regex:** `/\{\{(.*?)\}\}/g`
- **Placeholder:** `{{variable_name}}`
- **Missing values:** Replaced with empty string

### Variable Sources (contractVariables.service.ts)

**Worker:** `nombre`, `puesto`, `salario`, `rfc`, `curp`, `nss`, `domicilio_trabajador`  
**Prefixed:** `worker_nombre`, `worker_puesto`, `worker_salario`, etc.  
**Labor:** `curp_trabajador`, `rfc_trabajador`, `nss_trabajador`

**Project:** `nombre_obra`, `obra_nombre`, `proyecto_nombre`, `client_name`, `nombre_cliente`, `direccion_obra`  
**Prefixed:** `project_name`, `project_client`, `project_location`

**Organization:** `nombre_empresa`, `organization_name`, `org_nombre`

**Form/override:** `custom` map — any key-value overrides

**Auto-injected:** `fecha_contrato` — formatted as "7 de marzo de 2026"

### Function API

```typescript
parseTemplateVariables(template: string): string[]  // Extract variable names
buildVariableMap(options: BuildVariableMapOptions): Record<string, string>
replaceVariables(template: string, variableMap: Record<string, string>): string
processTemplate(template: string, options: BuildVariableMapOptions): string
```

---

## Generation Flow

### Single Contract (POST /contracts/generate)

**Body:**
```json
{
  "contract_type": "precio_alzado",
  "data": {
    "nombre_cliente": "...",
    "nombre_contratista": "...",
    "direccion_obra": "...",
    "monto_contrato": "...",
    "fecha_inicio": "...",
    "fecha_termino": "..."
  },
  "selected_clause_codes": ["DEC-001", "OBJ-001"]  // optional
}
```

1. Validate `contract_type` and required fields per type
2. `assembleContract(contractType, data, { selectedClauseCodes })` → `contractText`
3. HTML from template or clause assembly
4. PDF via `pdfService.generatePdf(html)` (Playwright or Puppeteer)
5. Upload PDF to Supabase Storage: `{organizationId}/{contractId}.pdf` or `{userId}/{contractId}.pdf`
6. Create `Contract` record: `contractId`, `contractType`, `formData`, `contractText`, `pdfPath`

**Contract ID format:** `CO-{YEAR}-{NNNN}` (e.g. CO-2026-0001)

### Bulk Contracts (POST /contracts/bulk)

**Query:** `?zip=true` — respuesta `application/zip` con un PDF por trabajador (`{tipoContrato}_{nombreTrabajador}.pdf`). Sin `zip` (o un solo trabajador en UI): `application/pdf` del primer contrato + cabecera `X-Contracts-Json` (base64) con metadatos de todos.

**Body:**
```json
{
  "payrollId": "uuid",
  "workerIds": ["uuid1", "uuid2"],
  "contractType": "laboral_indefinido"
}
```

1. Fetch payroll with items and workers
2. For each worker: build variable map from `worker`, `project`, `organization`
3. Override per worker: `salary`, `position`, etc. from overrides
4. **Un PDF por trabajador** (`generateSingleLaborContractPdf`)
5. Subida: bucket `contracts`, ruta **`{organizationId}/{workerId}/{contractId}.pdf`**
6. **Un registro `Contract` por trabajador** con `pdfPath` propio (URL pública única por fila)
7. ZIP opcional con `archiver` cuando `zip=true`

---

## Required Fields by Type

| Type | Required Fields |
|------|-----------------|
| precio_alzado | nombre_cliente, nombre_contratista, direccion_obra, monto_contrato, anticipo, porcentaje_retencion, fecha_inicio, fecha_termino |
| administracion | nombre_cliente, nombre_contratista, direccion_obra, honorarios_porcentaje, fecha_inicio, fecha_termino |
| remodelacion | nombre_cliente, nombre_contratista, direccion_obra, descripcion_remodelacion, monto_contrato, fecha_inicio, fecha_termino |
| laboral_indefinido | nombre_empresa, nombre_trabajador, puesto, salario, fecha_inicio |
| laboral_capacitacion | nombre_empresa, nombre_trabajador, puesto, fecha_inicio, duracion_capacitacion |
| laboral_determinado | nombre_empresa, nombre_trabajador, puesto, salario, fecha_inicio, fecha_termino |
| laboral_prueba | nombre_empresa, nombre_trabajador, puesto, salario, fecha_inicio, duracion_prueba |
| laboral_temporada | nombre_empresa, nombre_trabajador, puesto, salario, fecha_inicio, fecha_termino |
| laboral_obra | nombre_empresa, nombre_trabajador, puesto, salario, fecha_inicio |

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | /contracts/templates/upload | DOCX → HTML, variables |
| POST | /contracts/templates | Save custom template |
| GET | /contracts/templates | List custom templates (org) |
| GET | /contracts | List contracts of current organization (`organizationId`) |
| POST | /contracts/preview | Preview text (no PDF) |
| POST | /contracts/generate | Generate single PDF |
| POST | /contracts/bulk | Bulk labor contracts |

---

## Dependencies

- `contractAssembler.service.ts` — assembly logic
- `contractVariables.service.ts` — variable parsing/replacement
- `template.service.ts` — getTemplateByContractType
- `templateUpload.service.ts` — mammoth, parseTemplateVariables
- `pdf.service.ts` / `pdfPlaywright.service.ts` — PDF generation
- Supabase Storage — PDF storage
