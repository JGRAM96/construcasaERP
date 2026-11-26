# 09 — Sistema de contratos

## Flujo completo (desde código)

1. **Plantillas personalizadas:** `ContractTemplateCustom` (HTML + `variables` JSON); versiones en `ContractTemplateVersion`.
2. **Upload DOCX:** `templateUpload.service.ts` + mammoth → HTML; rutas bajo `/contracts/templates` (ver `templateUpload.routes.ts`).
3. **Variables:** catálogo en `modules/contracts/constants/contractVariablesCatalog.ts`; API `GET /contracts/variables`.
4. **Render:** `services/contracts/templateEngine.ts` — sustituye `{{...}}`; claves saneadas con `templateVariableSanitize.sanitizeTemplateVariable` para HTML corrupto desde Word.
5. **Validación:** `templateValidator.ts` — `extractTemplateVariables` + comprobación de valores faltantes.
6. **Variables de negocio:** `contractVariables.service.ts` + `contractVariableBuilder` (ensamblado de contexto worker/project/dates).
7. **PDF:** `pdf.service` / Playwright según env; controlador `contract.controller.ts` para generar, listar, preview, bulk, etc.

## Motor de templates

- Regex `\{\{(.*?)\}\}/g` con saneamiento de la clave antes de resolver path `a.b.c`.
- Fallbacks semánticos: `contractTemplateFallbacks.ts` (frontend tiene equivalente para preview local).

## Problemas detectados en código

1. **HTML en variables:** Word puede insertar etiquetas dentro de `{{ }}`; mitigado por **`sanitizeTemplateVariable`** (strip tags, `&nbsp;`, normalizar puntos).
2. **Inconsistencias:** catálogo canónico vs alias en `CONTRACT_VARIABLE_ALIASES` — alias solo en runtime (`buildVariableMap`), no en lista de UI.
3. **Warnings:** `validateTemplateVariables` devuelve `missing`; preview API puede devolver `missing` en errores; `payrollContractWarnings` para alinear contratos con nómina.

## Endpoints representativos (`contract.routes.ts`)

- `/contracts/variables` — catálogo
- `/contracts/preview` — HTML renderizado sin PDF
- `/contracts/templates/*` — CRUD plantillas
- Generación masiva / descarga — ver controlador

## Plantilla vs registro de contrato generado

- **`ContractTemplateCustom`** (y metadatos en `formData`, p. ej. `templateId`): define HTML y variables; vive en `contract_templates_custom`, no se duplica al generar.
- **`Contract`** (tabla `contracts`): un registro **por** PDF generado. Campo `contractId` (columna `contract_id`, **unique**): identificador de instancia, **independiente** del id de la plantilla.
- **`formData` (JSON) en `Contract`:** puede incluir `templateId` (referencia a la plantilla usada) y datos de contexto; no sustituye a `ContractTemplateCustom.id` como clave de unicidad de contrato.
- **`WorkerContract`** (`worker_contracts`): historial por trabajador/proyecto, con `templateId` opcional hacia `ContractTemplateCustom` y `pdfUrl`.

## Generación masiva de contratos laborales (desde nómina / bulk)

- Orquestación y persistencia: `generateUploadAndPersistBulkLaborContracts` en `contracts.service.ts` (llamada desde el controlador, p. ej. `bulkLabor`).
- Por cada fila (trabajador): se genera un PDF y se inserta un `Contract` con **`contractId` único** usando **`randomUUID()`** (Node `crypto`) en este flujo — **no** el patrón secuencial `CO-{año}-{n}` — para evitar colisiones bajo carga o concurrencia en la restricción unique de `contract_id`.
- El **enlace a plantilla** sigue yendo en `formData` (p. ej. `templateId`) cuando aplica, no reutiliza `contract_id` como id de plantilla.
- Múltiples contratos: un PDF y un registro `Contract` **por** trabajador; respuesta puede armar **ZIP** con varios PDFs (misma lógica de generación; compresión en memoria, p. ej. `buildContractsZipBuffer`).

## Quick contract y legal

- Módulos `quick-contract` y `legal` complementan flujos distintos al HTML custom (cláusulas SAT, etc.).
