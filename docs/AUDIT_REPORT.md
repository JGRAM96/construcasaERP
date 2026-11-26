# Informe de auditoría — Preparación para producción

**Alcance:** aplicación completa (frontend Next.js + backend Express/Prisma).  
**Método:** revisión estática del código y documentación existente (sin ejecución de pruebas E2E ni pentest).  
**Fecha:** 2026-03-17

---

## Resumen ejecutivo

| Severidad | Cantidad (indicativa) |
|-----------|------------------------|
| Crítica   | 3 |
| Media     | 12+ |
| Baja      | 15+ |

Los riesgos más relevantes para producción son: **bypass de facturación vía API**, **RBAC desactivado por defecto** y **huecos de permisos en rutas de solo membresía**.

---

## 1. AUTH & MULTI-TENANCY

### Mecanismos observados

- **JWT:** `authenticateUser` valida `Authorization: Bearer` con Supabase (`auth.getUser`).
- **Organización:** `attachOrganizationId` exige membresía en `OrganizationUser`, lee `X-Organization-Id` o primera membresía; valida trial expirado (mutaciones → 402 salvo ruta de upgrade).
- **Contexto Prisma:** `registerOrganizationScopeMiddleware` inyecta `organizationId` en `where` para un subconjunto de modelos (`Project`, `Worker`, `Supplier`, etc.). **`Contract` y otros modelos no están en la lista** — el comentario en código indica aislamiento manual en controladores.
- **Consultas raw:** bloqueadas salvo `runSystemRawQuery` / `safeQueryRaw` con scope explícito.

### Aislamiento entre organizaciones

- **Fortalezas:** Sin `X-Organization-Id` válido y usuario miembro, no se adjunta org; muchas rutas filtran por `req.organizationId` en servicios.
- **Riesgos:**
  - **`findUnique` / `update` / `delete` por id** en modelos con scope: el middleware **no** inyecta `organizationId` en el `where` (diseño documentado en `prismaOrganizationMiddleware.ts`). La seguridad depende de que cada handler valide `entity.organizationId === req.organizationId` o use queries que ya acoten por org.
  - **Modelo `Contract`:** fuera del middleware automático; cualquier olvido en el servicio puede exponer datos cruzados.
  - **Export / delete organización:** validan membresía o admin en controlador y usan `runWithOrganizationContext` — patrón correcto, no depende solo del header suelto.

### Fugas potenciales

- Endpoints que solo comprueban “mismo org” por **id adivinable** (p. ej. UUID de proyecto) sin **RBAC** pueden permitir que cualquier miembro de la org lea datos sensibles (ver sección 4).
- **`GET /legal/variables`:** sin `authenticateUser` (ruta pública respecto a auth); no filtra por tenant pero expone metadatos de cláusulas del catálogo global (ver sección 10).

---

## 2. BILLING & STRIPE

### Checkout

- **Flujo:** `POST /billing/create-checkout-session` con `priceId`, `attachOrganizationId`, `ensureOrganizationPlan`, crea sesión en `stripe.service.ts` con metadata y `subscription_data.metadata.organizationId`.
- **Cliente Stripe:** falla al arrancar si falta `STRIPE_SECRET_KEY` (evita arranque silencioso sin clave).

### Webhook

- **Ruta:** `POST /billing/webhook` con body **raw** antes de `express.json` (correcto para firma).
- **Eventos:** `checkout.session.completed`, `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`.
- **Sincronización BD:** actualiza `Organization` (plan, trial, IDs Stripe, `subscriptionStatus`, `currentPeriodEnd`). Mapeo **price → plan** vía `STRIPE_PRICE_PRO` / `STRIPE_PRICE_ENTERPRISE`; **precio desconocido → PRO por defecto** (riesgo de etiquetar mal el plan).

### Inconsistencias y casos límite

| Tema | Evaluación |
|------|------------|
| Pago fallido | `invoice.paid` no se dispara; org puede quedar en estado intermedio según otros eventos (`subscription.updated` → `past_due`, etc.). |
| Trial expirado | Middleware devuelve 402 en mutaciones; coherente con “solo lectura”. |
| Cancelación | Webhook pone `planType` BASIC y limpia campos de suscripción; coherente. |
| **Bypass crítico** | **`POST /organizations/:id/upgrade-plan`** permite al **owner** fijar `planType` (PRO/ENTERPRISE) **sin pasar por Stripe**. Esto **anula la fuente de verdad comercial** si el endpoint queda expuesto en producción. |

### Recomendación crítica

- Deshabilitar en producción, proteger con feature flag, o restringir solo a entornos de desarrollo / operaciones internas con secreto adicional.

---

## 3. CORE FLOWS

Para cada flujo: **éxito**, **fallos**, **validaciones faltantes** (síntesis).

### Crear proyecto

- **Éxito:** `POST /projects` con `ensureOrganizationPlan`, `planGuardProjectCapacity`, `requirePermission('projects','canCreate')`, creación con `organizationId`.
- **Fallos:** 403 plan límite; 402 trial; errores validación `name`/`clientName`.
- **Huecos:** `GET /projects` y `GET /projects/:id` **no** usan `requirePermission` — cualquier miembro de la org lista/ve proyectos (depende de RBAC real, ver §4).

### Crear trabajador

- **Éxito:** Rutas bajo `/projects/:projectId/workers` con `planGuardWorkerCapacity` y permisos `workers.*`.
- **Fallos:** Límites de plan; permisos RBAC si están activos.
- **Huecos:** Validación de datos personales / duplicados depende del servicio (revisar reglas de negocio en `workers.service.ts` fuera de este informe).

### Generar nómina

- **Éxito:** Endpoints con `requirePermission('payroll', ...)`; parte de generación PDF/contratos enlaza `planGuardContracts` en rutas específicas.
- **Fallos:** Permisos; posibles errores de negocio (semana cerrada, etc.).
- **Huecos:** Algunas rutas de nómina mezclan cadenas de middleware; conviene auditoría ruta por ruta para `ensureOrganizationPlan` donde aplique límite de módulo.

### Pedidos (material orders)

- **Éxito:** Diseño explícito: **sin** `planGuardFinancialAccess` — pedidos en BASIC; aislamiento org + RBAC.
- **Fallos:** 403 RBAC; validaciones de pedido en controller.
- **Huecos:** Política documentada en `orders.routes.ts`; alineada con negocio.

### Autocompletado de materiales

- **Éxito:** `GET /materials/search` con auth + org + `materials.canView`.
- **Fallos:** Sin permiso o sin org.
- **Huecos:** Catálogo global; rendimiento depende de índices en tabla de catálogo (ver §9).

### Generación de contratos

- **Éxito:** Rutas en `/contracts` con `ensureOrganizationPlan`, `planGuardContracts`, permisos `contracts.*`.
- **Fallos:** Plan sin `contractGeneration` (aunque BASIC en `plan.service` lo tiene en `true` — revisar coherencia producto).
- **Huecos:** Código legacy menciona guardado sin `organizationId` en algunos caminos (`contract.controller` — `console.warn`); riesgo de datos o rutas de storage mal prefijadas si `req.organizationId` falta.

### Contrato rápido

- **Éxito:** `preview` / `generate` con plan guard; `GET /quick-contract/form` sin plan guard (solo auth + org).
- **Huecos:** Sin `requirePermission` explícito en rutas quick-contract — cualquier rol miembro podría usar si RBAC no aplica.

---

## 4. RBAC & PERMISSIONS

### Comportamiento

- `requirePermission` consulta `RolePermission`; **`RBAC_ENFORCE` debe ser exactamente `'true'`** para denegar; si no, **pasa `next()` sin comprobar** (salvo `RBAC_LOG_ONLY`).
- `normalizeRole`: **`owner` se trata como `admin`** para la tabla de permisos.

### Endpoints sin `requirePermission` (muestra no exhaustiva)

- `GET /projects`, `GET /projects/:id`
- `GET /projects/:projectId/resident-summary` (resident)
- `GET /quick-contract/form`
- `POST /organizations` (crear org — solo auth)
- `GET /organizations/me`
- Varios endpoints de organización export/delete usan lógica propia (miembro/admin), no matriz RBAC

### Inconsistencia con `RBAC_ENFORCE`

- Documentación (`docs/RBAC_SYSTEM.md`) indica que **por defecto** el enforcement está desactivado → en producción, **roles pueden no limitar nada** aunque la UI oculte botones.

### Recomendaciones

- Fijar **`RBAC_ENFORCE=true`** en producción y pruebas de regresión por rol.
- Añadir `requirePermission` a rutas de lectura sensibles (proyectos, resident) si el modelo de amenaza lo exige.

---

## 5. PLAN SYSTEM

### Definición (`plan.service.ts`)

- **BASIC:** límites bajos; `financialAccess: false`, `subcontractAccess: false`, `globalDashboard: false`; **`contractGeneration: true`**.
- **PRO / ENTERPRISE:** límites mayores; flags financieros/subcontratos/dashboard activos.
- **Trial:** límites efectivos `TRIAL_EFFECTIVE_LIMITS` con overlay tipo PRO.

### Guards

- `planGuardProjectCapacity`, `planGuardWorkerCapacity`, `planGuardFinancialAccess`, `planGuardContracts`, etc., requieren `ensureOrganizationPlan` previo.

### Bypass

- **`POST /organizations/:id/upgrade-plan`** (ver §2) — **crítico**.
- **Stripe webhook** mal configurado (`STRIPE_PRICE_*`) puede asignar PRO por defecto.

### Frontend

- Página de billing depende de variables `NEXT_PUBLIC_STRIPE_PRICE_*`; sin ellas UX muestra aviso — no sustituye validación servidor.

---

## 6. ERROR HANDLING

- **Handler global** en `app.ts` captura `OrganizationContextRequiredError` y errores raw SQL; resto → 500 con `message`.
- **Inconsistencias:** mezcla de mensajes en español/inglés (`"Missing required parameter"` vs mensajes traducidos).
- **Errores silenciosos:** advertencias en pipeline de contratos (`organizationId` no set); dependencia de `console.error` sin métricas centralizadas.
- **Webhook Stripe:** errores en handler devuelven 500 — Stripe reintentará (adecuado si idempotencia está garantizada en updates).

---

## 7. DATABASE CONSISTENCY

### Integridad referencial

- Muchas relaciones usan **`onDelete: Cascade`** hacia `Organization` / `Project` / `Worker` — borrado org proyectado en cascada amplia (coherente con “eliminar empresa”).
- Algunos campos **`SetNull`** / **`Restrict`** (p. ej. ítems de nómina con worker) — pueden bloquear borrados si hay reglas de negocio.

### Datos huérfanos

- Riesgo bajo si se usa siempre Prisma; mayor riesgo en **Storage (Supabase)** si falla paso de borrado de archivos antes de cascade (código de delete org intenta limpiar storage primero — revisar idempotencia y fallos parciales).

### Migraciones

- `KNOWN_ISSUES.md` documenta drift Supabase vs Prisma — riesgo operativo en despliegues.

---

## 8. FRONTEND UX

- **Flujos rotos potenciales:** cuando API devuelve 402 (trial) o 403 (RBAC), el frontend debe mostrar mensajes claros; no auditado pantalla por pantalla.
- **Loading:** páginas críticas usan estados locales; cobertura desigual en listados largos.
- **Plan upgrade:** depende de env públicos; mensaje de “configuración incompleta” mejora UX pero no valida negocio.
- **RBAC UI vs API:** documentado en auditorías previas (`docs/audit_v2`) — usuario puede ver botón y recibir 403.

---

## 9. PERFORMANCE

- **Índices Prisma:** presencia de índices en tablas de alto tráfico (asistencia, nómina, etc.); **faltan índices explícitos** en varios modelos para filtros frecuentes por `organizationId` solo — depende de volumen (PostgreSQL puede usar seq scan en orgs pequeñas).
- **N+1:** posible en listados que incluyen relaciones; no perfilado en esta auditoría.
- **JSON 10mb** en `express.json` — límite alto; riesgo de payload grande en endpoints vulnerables a abuso.

---

## 10. SECURITY

- **Validación de entrada:** presente en muchos controladores; no unificada (p. ej. esquemas Zod).
- **SQL raw:** guard activo; bypass solo con helpers autorizados.
- **Autorización:**
  - **`GET /legal/variables`:** sin autenticación — enumeración de códigos de cláusula y texto vía variables (bajo riesgo de datos tenant, mayor riesgo de superficie innecesaria).
  - **CORS:** orígenes permitidos en lista; nuevos dominios requieren despliegue backend (`KNOWN_ISSUES` lo menciona).
- **Secretos:** Stripe y Supabase deben estar solo en servidor; claves públicas `NEXT_PUBLIC_*` correctamente separadas.

---

## Issues — priorización

### Críticos

1. **`POST /organizations/:id/upgrade-plan`** permite asignar plan pago sin Stripe — **eliminar, proteger o limitar a dev/staging**.
2. **`RBAC_ENFORCE` no activo por defecto** — en producción cualquier miembro puede actuar como admin si la ruta no valida más; **obligar `true` en prod**.
3. **Mapeo webhook Stripe** precio desconocido → PRO — puede facturar un plan y registrar otro; alinear precios y validar.

### Medios

4. `GET /projects` y `GET /projects/:id` sin `requirePermission` — revisar modelo de amenaza.
5. `GET .../resident-summary` sin permiso explícito — residente vs admin.
6. Quick contract: faltan permisos granulares en rutas.
7. Documentación `API_ENDPOINT_PERMISSION_MAP.md` **desactualizada** respecto al código actual — riesgo de decisiones erróneas.
8. Mensajes de error HTTP inconsistentes (i18n / códigos).
9. Pipeline contratos: caminos con `organizationId` ausente — riesgo de datos/storage.
10. **Debug CORS:** `console.log("Origin:", ...)` en `app.ts` — ruido y fuga de información en logs; retirar en producción.
11. Webhook / invoice: estructura `Invoice` API nueva vs legacy — código defensivo; mantener pruebas con Stripe CLI.
12. Trial + Stripe: coherencia entre `402` y estado en BD tras eventos asíncronos.

### Baja prioridad (mejoras)

13. Índices adicionales `(organization_id)` en tablas muy consultadas si el volumen crece.
14. Unificar validación con esquemas compartidos (OpenAPI / Zod).
15. Métricas y tracing (OpenTelemetry) para errores 5xx y latencia Prisma.
16. Tests E2E de aislamiento multi-tenant (dos orgs, intercambio de IDs).
17. Rate limiting en endpoints públicos o costosos (PDF, generación masiva).
18. Revisar límites `express.json` en rutas que no lo necesitan.

---

## Recomendaciones de remediación (orden sugerido)

1. **Deshabilitar o asegurar `upgrade-plan`** antes de lanzamiento comercial.
2. **Configurar `RBAC_ENFORCE=true`** y pruebas por rol; corregir rutas sin middleware.
3. **Quitar logs de depuración** de CORS/origen en producción.
4. **Auditar** todas las rutas sin `requirePermission` listadas en §4.
5. **Validar** mapeo Stripe price ↔ plan y tests de webhook.
6. **Actualizar** documentación de permisos y ejecutar prueba de regresión de flujos §3.

---

*Fin del informe.*
