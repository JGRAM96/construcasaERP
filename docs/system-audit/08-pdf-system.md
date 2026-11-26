# 08 — Sistema de PDF (crítico)

## Motor único: Playwright

**Fachada:** `backend/src/modules/pdf/services/pdf.service.ts` reexporta y añade `generateBulkContractsFromTexts` / `generateSingleLaborContractPdf`.

**Implementación:** `backend/src/modules/pdf/services/pdfPlaywright.service.ts`

- Navegador **compartido** vía `getBrowser()` en `pdfBrowser.ts` (Playwright `chromium.launch` singleton).
- Concurrencia limitada con **`p-limit`**: `PDF_MAX_CONCURRENCY` (default 2).
- Timeout de página `PDF_TIMEOUT_MS` = 60s.
- Logging: `devVerbose` start/end por job; `logAppError` en fallos con `jobId`, `kind`, `durationMs`.

## Utilidades

- `pdf.types.ts` — `GeneratePdfFromHtmlOptions`
- `pdfHtml.ts` — `contractTextToHtml` (markdown básico → HTML)
- `pdf.constants.ts` — `TEMPLATES_DIR`

## Generación de PDFs

| Caso | Función / flujo |
|------|-----------------|
| Contrato desde texto tipo markdown | Plantilla `templates/contractTemplate.html` + `{{CONTRACT_CONTENT}}` → `generateContractPDF` |
| HTML arbitrario | `generatePdfFromHtml` |
| Recibos nómina | `payrollReceipt.service.ts` — formato Letter/A4 según opciones |
| Contrato laboral (una vista HTML por trabajador) | `generateSingleLaborContractPdf` vía fachada `pdf.service` — p. ej. en bucle de **bulk** (`contracts.service.ts`); un PDF por invocación; el motor y límites de concurrencia son los mismos |

**Bulk / ZIP (contratos):** el empaquetado en ZIP se hace **después** de generar los buffers PDF en el controlador; no cambia el motor ni las opciones de Playwright, solo el envío (uno o múltiples archivos al cliente). Ver `09-contracts-system.md`.

**Build backend:** `npx playwright install chromium` (post-`tsc`).

## Riesgos de memoria / estabilidad

1. **Singleton:** un proceso compartido; páginas concurrentes limitadas por `p-limit`; `page.close()` en `finally` con `.catch`.
2. **`--disable-dev-shm-usage`:** en `pdfBrowser.ts` para contenedores.

## Flujo resumido

1. Obtener browser singleton.
2. `newPage()` → `setContent(html, { waitUntil: 'load' })` → `page.pdf(...)`.
3. Cerrar página en `finally`.
