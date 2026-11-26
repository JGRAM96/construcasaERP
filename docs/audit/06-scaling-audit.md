# 06 — Escalado y concurrencia

**Base:** `inMemoryJobQueue.ts`, `pdfPlaywright.service.ts`, `payrollReceipt.service.ts`, `createApp.ts`, Prisma client singleton.

## Cola de trabajos

- **`InMemoryJobQueue`** (`backend/src/core/jobs/inMemoryJobQueue.ts`): FIFO en **memoria del proceso**, concurrencia configurable `PAYROLL_QUEUE_CONCURRENCY` (default **1**).
- **Implicación:** no hay persistencia ni reintentos entre reinicios; un crash pierde trabajos encolados.
- **Multi-instancia:** si el API escala a **varias réplicas**, cada instancia tiene **su propia cola** — no hay coordinación global (duplicación de trabajo o carreras según diseño).

## Límites de concurrencia PDF

- **`p-limit`** en `pdfPlaywright.service.ts` — `PDF_MAX_CONCURRENCY` (default **2**) limita cuántas generaciones PDF concurrentes (páginas) pueden ejecutarse en ese proceso.

## Operaciones pesadas en el ciclo request/response

- Generación síncrona de PDF en algunos endpoints (hasta timeout 60s).
- Nómina: encolado explícito para rutas que devuelven job/poll (`payrollReceipt.service.ts` — revisar handlers que esperan vs los que delegan).

## ¿Qué rompe con más usuarios?

Escenarios **cualitativos** basados en el código (no load tests):

| Escala | Efecto probable |
|--------|------------------|
| **~10 usuarios** | Cola de nómina serial (concurrency 1) — picos de espera en generación masiva; PDFs encadenados. |
| **~100 usuarios** | Mismo proceso: CPU/mem por Chromium; latencia en endpoints PDF; riesgo de **timeouts** si muchas generaciones simultáneas. |
| **~1000 usuarios** | **Varias réplicas** sin cola compartida → jobs duplicados o inconsistentes; DB pool agotado si Prisma no dimensionado; **storage** y **Playwright** como recurso compartido único por instancia — cuello duro. |

## Cuellos de botella identificados

1. **Singleton Playwright** (`pdfBrowser.ts`) — punto único de fallo y de presión de memoria.
2. **Cola en memoria** — no apta para horizontal scaling sin Redis/SQS.
3. **Express single-thread** — CPU-bound PDF bloquea el event loop menos de lo que parece (async), pero memoria y fds sí presionan.
4. **Sin rate limiting** visible en `createApp.ts` para API pública — abuso posible (coste y DoS lógico).

## Conclusión crítica

El sistema está optimizado para **bajo volumen y una instancia**. Escalar horizontalmente **sin** cola externa y sin revisar PDF + RBAC + storage es **frágil**.
