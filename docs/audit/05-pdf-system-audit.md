# 05 — Sistema PDF

**Base:** `backend/src/modules/pdf/`, `payrollReceipt.service.ts`, `pdfPlaywright.service.ts`, `pdfBrowser.ts`, `package.json` (script `start`).

## Playwright

- **Lanzamiento:** `pdfBrowser.ts` — `chromium.launch({ headless: true, args: [...] })` sin `executablePath` en código; instalación de browsers en **`start`** vía `npx playwright install chromium && node dist/app.js` (`backend/package.json`).
- **Singleton:** una promesa global `browserPromise` reutilizada — **un proceso navegador para todo el API**.

## Generación HTML

- **`pdfPlaywright.service.ts`:** `page.setContent(html)` + `page.pdf()` con márgenes por defecto; timeout 60s; **`p-limit`** (`PDF_MAX_CONCURRENCY`, por defecto 2) para limitar páginas concurrentes.
- **`contractTextToHtml`** y plantillas bajo `pdfHtml.ts` / `TEMPLATES_DIR` — pipeline HTML distinto del “contrato markdown” si existe otra ruta (documentado en otros informes del repo).

## Nómina vs contratos

- **Nómina:** generación masiva y **cola en memoria** (`payrollQueue` en `backend/src/core/jobs/inMemoryJobQueue.ts`) desde `payrollReceipt.service.ts` — PDFs combinados y jobs en background para no bloquear respuesta HTTP.
- **Contratos / otros PDFs:** misma familia Playwright en muchos flujos, pero **carga y colas** distintas (nómina acumula métricas `PayrollProcessingMetric` en schema).

## Rendimiento y riesgos

| Riesgo | Evidencia |
|--------|-----------|
| **Cuello de botella global** | Un solo `Browser` compartido; picos serializan o esperan según `PDF_MAX_CONCURRENCY` por *páginas*, no por instancias de browser. |
| **Memoria** | Chromium en el mismo proceso Node — OOM posible bajo muchas páginas/tab concurrentes mal cerradas; `page.close()` en `finally` mitiga por job. |
| **Tiempo de request** | Timeout 60s por PDF; requests largos si no se usa cola async. |
| **Reutilización** | Lógica HTML/PDF duplicada conceptualmente entre módulos (contratos vs recibos); dependencia fuerte de `getBrowser()`. |

## Reutilización

- **Acoplado:** cualquier cambio en Playwright (versión, flags, instalación en runtime) afecta **todos** los PDFs.
- **Fortaleza:** `p-limit` centralizado evita abrir 50 páginas a la vez.

## Recomendaciones técnicas (código)

- Monitorizar **memoria RSS** del proceso en Render si hay picos de nómina.
- Considerar **browser pool** o proceso worker separado solo si el volumen lo exige; la cola in-memory ya serializa parte del trabajo de nómina.
