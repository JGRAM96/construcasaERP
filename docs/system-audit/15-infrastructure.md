# 15 — Infraestructura y deploy

## Evidencia en el repositorio

- **No** hay `Dockerfile` ni `render.yaml` en la raíz del repo auditado (búsqueda por glob).
- El código asume **proceso Node** (`node dist/app.js`, `next start`).
- Documentación histórica en otros archivos del repo puede mencionar Render; **esta auditoría se basa solo en código + scripts**.

## Backend

- **Puerto:** `PORT` env, default **10000** en `app.ts`.
- **Health:** `GET /health` → JSON `{ status, service }`.
- **Build:** `npm run build` → `prisma generate && tsc && npx playwright install chromium`.

## Frontend

- **Build:** `next build`.
- **API URL:** `NEXT_PUBLIC_API_URL` — si falta, apunta a `http://localhost:3000` en `apiClient.ts` (desalineación típica con API en 10000 en dev).

## Variables de entorno (muestra no exhaustiva)

| Variable | Uso en código |
|----------|----------------|
| `DATABASE_URL` / `DIRECT_URL` | Prisma |
| `STRIPE_SECRET_KEY` | Obligatorio al importar stripe.service |
| `STRIPE_WEBHOOK_SECRET` | Webhook |
| `FRONTEND_URL` | CORS fallback, Checkout, emails, fallback de enlace en lead magnet Excel |
| `CORS_ORIGINS` | Lista orígenes |
| `PDF_MAX_CONCURRENCY` | Playwright p-limit |
| `PAYROLL_QUEUE_CONCURRENCY` | Cola nómina |
| `RBAC_ENFORCE` | Permisos |
| `RESEND_API_KEY`, `DEMO_REQUEST_ADMIN_EMAIL`, `RESEND_FROM_EMAIL` | Emails (incl. demo, lead magnet) |
| `LEAD_MAGNET_EXCEL_URL` (backend) | URL pública del Excel del lead magnet; prioridad sobre construir con `FRONTEND_URL` |
| `NEXT_PUBLIC_META_PIXEL_ID` (frontend) | Si está definida (y no vacía), el layout de la ruta de plantilla carga el componente cliente `MetaPixelLoader` para el pixel; si falta, no se inyecta el script |
| `NEXT_PUBLIC_API_URL` | Base del `apiClient` en frontend |

## Límites RAM/CPU

- **No** están definidos en el repo; dependen del proveedor (p. ej. plan Render).
- **PDF + Puppeteer/Playwright** son los mayores consumidores; cold start y `/dev/shm` son factores típicos en PaaS.

## Riesgos actuales

1. **Chromium** en build/start aumenta tamaño y tiempo de deploy.
2. **Cola en memoria** no es segura con múltiples réplicas.
3. **Singleton Playwright** por proceso — múltiples workers de proceso OS = múltiples browsers.
