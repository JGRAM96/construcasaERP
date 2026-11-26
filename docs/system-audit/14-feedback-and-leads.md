# 14 — Feedback y demos (leads)

## `POST /feedback`

- **Ruta:** `backend/src/modules/feedback/feedback.routes.ts` → `authenticateUser` + `submitFeedback`.
- **Persistencia:** `UserFeedback` en Prisma (`message`, `currentRoute`, `userId`, `userEmail` opcional).
- **Límites:** mensaje max 8000 caracteres; ruta max 2048.
- **Correo:** el controlador **no** envía email automático en el fragmento leído; solo `201 { ok, id }`.

## `POST /demo-request`

- **Ruta:** `demoRequest.routes.ts` — **sin autenticación** (público).
- **Controlador:** `demoRequest.controller.ts`:
  - Valida nombre + email.
  - Crea fila `DemoRequest` (name, email, phone opcional, message opcional).
  - Llama `sendDemoRequestAdminNotification` (Resend) en fire-and-forget; requiere `RESEND_API_KEY` y `DEMO_REQUEST_ADMIN_EMAIL` (si faltan, warn y no envía).
  - Log: `console.log("NEW DEMO REQUEST", ...)`.

## Uso para marketing

- Demo requests son **leads** almacenados en BD + notificación por correo al admin si está configurado.
- Feedback es **soporte/producto** con contexto de ruta para reproducir bugs.

## Lead magnet (plantilla Excel / Resend)

- **Correo:** `backend/src/core/email/sendLeadMagnetEmail.ts` — envía un email al usuario (p. ej. descarga) vía **Resend**; requiere `RESEND_API_KEY`.
- **Enlace al Excel, no adjunto:** el cuerpo del correo incluye un **enlace (URL)**, no se adjunta el `.xlsx`. La URL se resuelve con prioridad: env **`LEAD_MAGNET_EXCEL_URL`**; si no está definida, se construye con **`FRONTEND_URL`** y ruta por defecto (ver lógica en el archivo). Si faltan ambos, el envío se omite con log.
- Uso asociado a landing/lead (p. ej. flujos bajo `plantilla-control-obra` / componentes de captura) según la app.

## Consideraciones

- **Spam / rate limit:** no hay throttle en el código de rutas revisado; mitigación típica sería WAF, captcha o rate limit en edge.
- **PII:** emails y mensajes en tablas claras; cumplimiento GDPR/LFPDPPP es responsabilidad operativa.
