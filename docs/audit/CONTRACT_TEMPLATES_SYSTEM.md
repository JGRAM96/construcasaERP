# Sistema de plantillas de contrato

**Objetivo:** describir dónde viven las plantillas, cómo se renderizan, variables y viabilidad de migración a Word editable.

---

## 1. Dónde se almacenan

| Capa | Ubicación | Contenido |
|------|-----------|-----------|
| **BD — plantillas por tipo** | `ContractTemplate`, `ContractTemplateLaboral` | `templateName`, `contractType` (único), `clauseCodes[]` — **no** guardan HTML; referencian cláusulas por código. |
| **BD — cláusulas** | `Clause` | `clauseText` con placeholders `{{variable}}`, `contractTypes[]`, categoría. |
| **BD — plantillas custom por org** | `ContractTemplateCustom` | `html` (string), `variables` (JSON), `organizationId`. |
| **FS — shell PDF** | `backend/templates/contractTemplate.html` | Wrapper HTML con `{{CONTRACT_CONTENT}}` para inyectar cuerpo. |
| **FS — recibos** | `backend/templates/payroll_receipt.html` | Distinto pipeline (nómina). |

**Código:** `template.service.ts` resuelve `ContractTemplate` vs `ContractTemplateLaboral` según prefijo `laboral_` en `contractType`.

---

## 2. Cómo se renderizan

1. **`getTemplateByContractType`** obtiene la fila de plantilla y la lista `clauseCodes`.
2. **`contractAssembler.service`** carga cláusulas desde Prisma, agrupa por secciones legales (mapa `SECTION_MAP` / ordinales), concatena textos.
3. **`replaceVariables` / `contractVariables.service`** sustituye `{{nombre_variable}}` por valores del formulario o del mapa enriquecido (`fecha_contrato`, etc.).
4. El resultado es **`contractText`** (markdown-like con `##`).
5. **PDF:** `pdf.service` convierte markdown básico a HTML (`##` → `<h2>`, párrafos) y lo inserta en `contractTemplate.html`, luego Puppeteer/Playwright.

**Plantilla custom (bulk o futuro):** HTML ya compuesto; `replaceVariables` sobre el HTML; PDF con `rawHtml: true` para no pasar por conversión markdown.

**Upload DOCX:** `templateUpload` — convierte DOCX → HTML y extrae variables (rutas bajo `/contracts/templates/*`); permite persistir en `ContractTemplateCustom`.

---

## 3. Variables dinámicas y placeholders

- **Sintaxis:** `{{variable}}` en textos de cláusulas y en HTML custom.
- **Origen de valores:** formulario del constructor (`data`), o mapa generado (`buildVariableMap` con worker, proyecto, overrides en bulk).
- **Preview:** `POST /contracts/preview` devuelve solo texto ensamblado — útil para validar variables sin PDF.

---

## 4. Limitaciones actuales

- No hay editor WYSIWYG integrado para cláusulas en producción; cambios en texto legal suelen ser vía BD/seed o pipelines de datos.
- **Dos familias** de plantilla (construcción vs laboral) + **custom** por org aumentan superficie de pruebas.
- Variables requeridas en modo “cláusulas seleccionadas” se infieren por regex sobre `clauseText` — riesgo si el formato de placeholder cambia.
- Markdown del ensamblador es **subset** fijo; tablas complejas o estilos finos dependen de post-proceso o HTML custom.

---

## 5. Viabilidad: migrar a sistema tipo “Word editable”

| Factor | Evaluación |
|--------|------------|
| **Ya existe ingestión DOCX** | `templateUpload` acerca el flujo a “subir Word → HTML”; viable como paso intermedio. |
| **Edición colaborativa en Word** | Requeriría versionado, bloqueo, diff legal — **fuera** del alcance actual. |
| **Render final** | Seguiría siendo HTML → PDF (navegador headless); Word nativo como fuente única implicaría motor distinto (LibreOffice server, Graph API) — nuevo coste operativo. |
| **Variables** | Word tradicional usa campos MERGE; habría que mapear MERGE → mismo modelo `{{}}` o sustituir antes de guardar HTML. |

**Conclusión:** migración **incremental** viable: fortalecer flujo DOCX→HTML→variables JSON→PDF ya alineado con `ContractTemplateCustom`. Un editor Word online embebido sería un producto aparte (licencias, almacenamiento, compliance).

---

## 6. Recomendaciones breves

- Documentar lista canónica de `variable` por tipo de contrato (más allá del regex).
- Tests de snapshot sobre `assembleContract` para tipos críticos.
- Unificar criterio de “raw HTML” vs markdown en un solo flag documentado en `pdf.service`.
