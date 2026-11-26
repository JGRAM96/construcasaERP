# 01 — Overview general (Tuvia)

**Fuente:** código en `frontend/`, `backend/`, `backend/prisma/schema.prisma`.  
**Última lectura:** auditoría estática del repositorio.

## Qué es Tuvia (desde el código)

- **Nombre en paquetes:** `constructor-contratos-frontend` (frontend), `tuvia-api` (backend). El health check del API responde `service: "constructor-contratos-obra"` (`backend/src/createApp.ts`).
- **Dominio funcional:** aplicación web para **constructoras / obra en México**: proyectos (obras), trabajadores, asistencia, **nómina por obra**, pedidos de materiales, subcontratos, proveedores, movimientos financieros, **contratos** (motor legal + plantillas HTML/PDF), facturación Stripe por **organización**, permisos RBAC por rol, feedback y solicitudes de demo.

## Stack completo

| Capa | Tecnología | Evidencia |
|------|------------|-----------|
| **Frontend** | Next.js 15, React 19, App Router, Tailwind CSS | `frontend/package.json`, `frontend/src/app/` |
| **Auth cliente** | Supabase JS + `@supabase/ssr` | `frontend/lib/supabaseClient.ts`, `apiClient.ts` |
| **Backend** | Node.js, Express 4 | `backend/src/createApp.ts`, `backend/src/app.ts` |
| **Auth API** | Supabase Auth (JWT `Authorization: Bearer`) | `backend/src/core/auth/auth.middleware.ts`, `core/supabase/client.ts` |
| **Base de datos** | PostgreSQL + Prisma 5 | `backend/prisma/schema.prisma` |
| **Pagos** | Stripe (Checkout + webhooks) | `backend/src/modules/billing/` |
| **PDF** | Playwright (singleton + p-limit) | `pdf.service.ts`, `pdfPlaywright.service.ts`, `pdfBrowser.ts` |
| **Email** | Resend | `backend/src/core/email/email.service.ts` |
| **Otros** | Archiver (ZIP), mammoth (DOCX→HTML), OpenAI (dependencia presente) | `backend/package.json` |

## Servicios externos (integraciones explícitas en código)

- **Supabase:** validación de JWT en backend; sesión en frontend.
- **Stripe:** suscripciones, webhooks en `POST /billing/webhook` (body raw).
- **Resend:** correos (invitaciones, notificación de demo, etc.).
- **Almacenamiento:** URLs firmadas / paths en storage (módulo `storage`); paths en modelos (`pdf_path`, `file_url`, etc.).

## Diagrama textual (alto nivel)

```
[Browser Next.js]
    |  HTTPS
    |  Bearer JWT (Supabase) + X-Organization-Id
    v
[Express API :PORT env, default 10000 en app.ts]
    |-- auth.middleware (Supabase getUser)
    |-- attachOrganizationId (Prisma: membresía / org por defecto)
    |-- ensureOrganizationPlan (límites plan + uso)
    |-- ensureActiveSubscription (402 en escrituras si admin y sin sub/trial)
    |-- requirePermission (RBAC opcional RBAC_ENFORCE)
    v
[Prisma + PostgreSQL]
    |-- Middleware tenant: organizationId en findMany/findFirst/...
    v
[Stripe webhooks] ---> actualiza Organization (plan, subscriptionStatus, ...)

[PDF] generateFromHtml / Playwright singleton + p-limit
[Cola] InMemoryJobQueue (nómina recibos background)
```

## Variables de entorno críticas (no exhaustivo)

- Backend: `DATABASE_URL`, `DIRECT_URL`, `PORT`, Supabase keys, `STRIPE_*`, `FRONTEND_URL`, `CORS_ORIGINS`, `PDF_MAX_CONCURRENCY`, `PAYROLL_QUEUE_CONCURRENCY`, `RBAC_ENFORCE`, `RESEND_API_KEY`, etc.
- Frontend: `NEXT_PUBLIC_API_URL` (default en código apunta a `http://localhost:3000` — debe alinearse con el puerto real del API en dev), Supabase públicas.

## Nota de nomenclatura

El repositorio mezcla nombres legacy (“constructor-contratos”) con marca “Tuvia” en UI; la documentación técnica debe referirse a **rutas y módulos reales** del código.
