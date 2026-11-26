# 16 — Riesgos y deuda técnica (detectados en código)

| # | Problema | Evidencia / impacto |
|---|----------|---------------------|
| 1 | **Variables de plantilla con HTML** | Word corrompe `{{ }}`; mitigado con `sanitizeTemplateVariable` — riesgo residual si aparecen entidades no contempladas. |
| 2 | **Solo Playwright** | Mantener `PDF_MAX_CONCURRENCY` acorde a RAM del host. |
| 3 | **Cola en memoria** | `InMemoryJobQueue` — pérdida de jobs, no escalable horizontalmente. |
| 4 | **RBAC opcional** | `RBAC_ENFORCE` — si false, permisos de tabla no aplican. |
| 5 | **findUnique sin filtro org automático** | Comentarios en `prismaOrganizationMiddleware` — riesgo de **IDOR** si un controlador asume scope sin validar. |
| 6 | **Plan usuario deprecated** | Modelo `UserPlan` coexistiendo con plan por org — confusión datos legacy. |
| 7 | **Trial / Stripe** | Múltiples fuentes históricas (`isTrial` deprecado, `trialEndsAt`, Stripe) — requiere disciplina en webhooks. |
| 8 | **Frontend API URL default** | `localhost:3000` puede no coincidir con API → errores en dev. |
| 9 | **Demo/feedback sin rate limit** | Abuso posible en endpoints públicos o autenticados. |
| 10 | **Dependencia OpenAI** | Presente en `package.json`; superficie de costo/seguridad si se expone sin control. |

## Validación fuerte

- Validación de entrada mixta (JSON 10mb) — rutas deben validar esquemas; no hay capa Zod global visible en `createApp.ts`.

## Observabilidad

- Logging estructurado en partes (Stripe, RBAC); no hay trazas unificadas obligatorias en todos los módulos.
