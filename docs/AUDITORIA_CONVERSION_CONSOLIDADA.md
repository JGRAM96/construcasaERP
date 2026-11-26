# Auditoría consolidada: conversión Demo → Registro → Pago

Documento único para transferir contexto a otro asistente (p. ej. ChatGPT).  
Basado en **código real** del repo `tuvia` (abril 2026). No es teoría genérica.

---

## Índice

1. [PARTE 1 — Registro, trial y acceso a la plataforma](#parte-1--registro-trial-y-acceso-a-la-plataforma)
2. [PARTE 2 — Fricción Stripe (billing)](#parte-2--fricción-stripe-billing)
3. [PARTE 3 — Demo → conversión (UX y producto)](#parte-3--demo--conversión-ux-y-producto)
4. [PARTE 4 — Botón flotante e implementación técnica](#parte-4--botón-flotante-e-implementación-técnica)
5. [PARTE 5 — Riesgos de conversión y recomendaciones](#parte-5--riesgos-de-conversión-y-recomendaciones)
6. [Referencias de archivos clave](#referencias-de-archivos-clave)

---

## PARTE 1 — Registro, trial y acceso a la plataforma

### Qué ocurre al registrarse

- **`signUp` (Supabase)** en `frontend/src/app/register/page.tsx`: solo crea usuario auth; **no** crea organización ni trial.
- **Organización + trial 14 días sin tarjeta** se crean en **`POST /organizations`** → `createOrganization` en `backend/src/modules/organizations/services/organizations.service.ts`:
  - `trialEndsAt = now + 14 días`
  - `planType: BASIC`, `isTrial: true`, membresía `owner`
- El flujo típico es **`frontend/src/app/onboarding/step-1/page.tsx`**: si no hay org, `POST /organizations`, luego `PATCH .../complete-onboarding`, luego `router.push("/onboarding/choose-plan")`.
- **`POST /organizations`** solo usa `authenticateUser` (sin `ensureActiveSubscription`) — permite crear la primera org en frío (`organizations.routes.ts`).

### Acceso (¿“toda” la plataforma?)

- **`hasSubscriptionAccess`** (`backend/src/core/plans/ensureActiveSubscription.ts`):
  - Si hay **`stripeSubscriptionId`** no vacío → solo **`subscriptionStatus` ∈ {`active`, `trialing`}.
  - Si **no** hay sub Stripe → acceso si **`trialEndsAt` > ahora**.
- **`ensureActiveSubscription`**: sin acceso, escrituras → **402** (salvo bypass `/billing/*`, allowlist `GET /organizations/me`, `POST /billing/create-checkout-session`, `GET /user/plan`); muchos GET permiten lectura salvo rutas “de valor”.
- **Middleware Next** (`frontend/src/middleware.ts`): tras `onboardingCompleted`, permite app si `subscriptionStatus` active/trialing **o** `trialEndsAt` vigente — alineado con trial local.
- **Plan BASIC**: el trial desbloquea el **gate de suscripción**, **no** elimina límites de plan (`plan.service.ts`, `planGuard.ts`: proyectos, trabajadores, usuarios, flags tipo financiero/contratos).

### Tarjeta / Stripe en el registro

- **No** en registro Supabase ni en creación de org.
- Stripe Checkout (`stripe.service.ts`: `payment_method_types: ["card"]`) cuando el usuario elige plan en **`choose-plan`** o facturación.
- **`choose-plan`**: Arranque/Crecimiento envían checkout **sin** `trialDays`; Empresa envía **`trialDays: 14`** (trial Stripe, distinto del trial local en BD).

### Trial: híbrido

- **Local**: `trialEndsAt` en `Organization` si no hay sub Stripe vinculada.
- **Stripe**: con `stripeSubscriptionId`, **`trialEndsAt` no entra** en la rama de acceso.
- **Riesgo**: org con Stripe vinculado pero estado ≠ active/trialing → puede perderse el salvavidas del `trialEndsAt` aunque la fecha local siga vigente.

### Documentación vs código

- `docs/system-audit/06-billing-system.md` y `docs/system-audit/14-plan-limits-subscription-audit.md`: en línea con lo anterior; el doc 14 documenta desalineación posible frontend/backend cuando hay Stripe pero estado no es active/trialing.

### Matiz de negocio

- Decir “trial al registrarse” es **impreciso**: es más correcto **“al crear la primera organización en onboarding (paso 1)”**.

---

## PARTE 2 — Fricción Stripe (billing)

### Archivos

- `backend/src/modules/billing/billing.routes.ts`
- `backend/src/modules/billing/billing.controller.ts`
- `backend/src/modules/billing/stripe.service.ts`
- `backend/src/modules/billing/stripe.webhook.ts`

### Flujo de pago (feliz)

1. `POST /billing/create-checkout-session` → `createCheckoutSession` (metadata `organizationId`, `subscription_data.metadata`).
2. Usuario paga; redirect a `FRONTEND_URL/billing/success?session_id=…`.
3. **`BillingSuccessFlow`**: opcional `GET /billing/confirm-session`, polling `GET /organizations/me`.
4. Webhook **`checkout.session.completed`** → `applyActiveSubscription` (actualiza org, plan mapeado por price id, etc.).
5. **`confirm-session`** reutiliza `syncOrganizationFromSubscriptionAfterCheckout` como respaldo.

### Puntos de ruptura

- **`FRONTEND_URL`** mal/absente → URLs rotas en Checkout.
- Error en **`stripe.subscriptions.list`** en checkout: código **no bloquea** checkout (riesgo edge de duplicidad).
- **`confirm-session`** solo si hay **`checkout_org_id` en `localStorage`**; si no, dependencia de webhook + polling (~20 s máx.).
- Webhook con **`STRIPE_WEBHOOK_SECRET`** ausente → 503.
- Algunos paths del webhook hacen **`return` sin error** (metadata/customer faltantes) → Stripe marca evento procesado pero **org puede no actualizarse**.

### Quién puede pagar

- **`isAccountAdminRole`** (`backend/src/core/organizations/accountRole.ts`): solo **`owner`** y **`admin`** en checkout, portal, confirm-session y `update-subscription`.

### Escenarios críticos

| Escenario | Efecto |
|-----------|--------|
| Falta **`STRIPE_SECRET_KEY`** | `stripe.service.ts` lanza **al importar** → proceso puede no arrancar. |
| **`priceId` no mapea** a env | Se actualiza org con datos Stripe; **`planType`** puede no actualizarse; opcional **`billingPendingReview`** (según env). |
| Webhook handler falla (500) | Se borra fila de evento para **reintento** Stripe. |
| **`past_due`** con sub vinculada | Acceso puede bloquearse (`hasSubscriptionAccess` no incluye past_due). |
| **`invoice.payment_failed`** | Principalmente alertas/email; estado org viene de otros eventos (lag). |

### Upgrade

- `POST /billing/update-subscription`: cambio de price en misma suscripción, prorrateo; requiere IDs coherentes en BD; **`planType`** en BD depende de webhooks posteriores.

### Evaluación “¿compraría?”

- Funciona si env y Stripe están bien configurados y el usuario es owner/admin.
- Frustración: pago ok pero UI lenta/confusa sin `localStorage`; past_due corta acceso; precio desconocido con acceso pero límites mal alineados.

---

## PARTE 3 — Demo → conversión (UX y producto)

### Implementación demo

- Rutas bajo `frontend/src/app/demo/*`; middleware marca `x-tuvia-demo` y no exige Supabase para `/demo`.
- Layout: `frontend/src/app/demo/layout.tsx` → `AppShellProviders` + **`DemoFloatingCTA`**.
- Navegación: **`AppLink`** / **`usePrefixedHref`** / **`useAppRouter`** anteponen `/demo` cuando corresponde.
- **`useOrganizationPlan`**: en `/demo/*` devuelve **`DEMO_FULL_UNLOCK_PLAN`** (ENTERPRISE sintético, billing “active”) — UI siempre “desbloqueada”.
- **`PlanUpgradeModalHost`**, **`SubscriptionReadOnlyBanner`** no se muestran en demo; **`TrialBanner`** no aplica con membresía demo (`trialEndsAt: null`, `subscriptionStatus: active`).

### Dónde se pierde el usuario

- **Topbar**: **`ScheduleDemoButton`** (“Agendar demo”) visible también en demo → compite con registro directo.
- **Copy contextual** (`DemoRouteConversionCopy` en `frontend/components/demo/demoConversionCopy.tsx`): solo **workers, attendance, payroll, financial**; muchas rutas demo sin narrativa de conversión.
- **`DemoFinalCtaBlock`** en recibo: botón con **`href="#"`** → CTA roto.
- **Flotante**: texto “Crear mi cuenta gratis” pero **`router.push("/login")`** → desalineación texto/destino.

### Pantallas de mayor intención (inferencia negocio)

- **Dashboard admin**: métricas + slots `demoConversionIntro` / AfterMetrics / Trust / Footer.
- **Nómina** (`/demo/payroll`): dolor económico explícito en copy.
- **Financiero/costos** (`/demo/financial`): presupuesto vs real + bloque confianza.
- **Recibo** (`/demo/recibo`): buen copy arriba; CTA final roto anula el cierre.

---

## PARTE 4 — Botón flotante e implementación técnica

### Ubicación técnica actual

| Elemento | Ubicación |
|----------|-----------|
| Componente | `frontend/src/components/demo/DemoFloatingCTA.tsx` (`"use client"`) |
| Montaje | `frontend/src/app/demo/layout.tsx` (hermano de `AppShellProviders`, cobertura global `/demo/*`) |

### Estrategia recomendada

- Mantener **fixed** bottom (ya implementado); valorar padding inferior en `<main>` demo si tapa contenido.
- **Redirect principal**: `/register` con `next` a onboarding (no solo `/login`).
- **Modal**: opcional para 1–2 frases de valor (14 días sin tarjeta); evitar largo.
- **Tracking mínimo**: atributos `data-*` o beacon con **`pathname`** origen + tipo de CTA (`floating`, `recibo`, etc.).

### Copy contextual sugerido (flotante o subtítulo)

| Contexto | Ángulo | Ejemplo |
|----------|--------|---------|
| Dashboard | Control | “Lleva esto a tus obras en vivo” |
| Nómina | Dinero | “Evita errores caros en pagos” |
| Asistencia | Disciplina | “Que cada día quede registrado” |
| Costos/financiero | Pérdidas | “Ve el costo real antes de que escape” |
| Recibo | Auditoría | “Así documentas cada pago” |

---

## PARTE 5 — Riesgos de conversión y recomendaciones

### Problemas críticos (resumen)

| ID | Problema | Impacto |
|----|----------|---------|
| P1 | CTA recibo `href="#"` | Alto — rompe confianza |
| P2 | “Agendar demo” en topbar dentro de demo pública | Alto — desvía del registro |
| P3 | Flotante → `/login` vs copy “crear cuenta” | Alto |
| P4 | Copy solo en 4 rutas vía `DemoRouteConversionCopy` | Medio |
| P5 | Demo “Enterprise ilimitada” vs BASIC real | Medio — expectativa |
| P6 | Sin tracking clics/origen | Medio |

### Inconsistencias UX / backend (post-demo)

- Demo no muestra límites ni modales de plan; tras registro el usuario **sí** choca con BASIC + Stripe en choose-plan.
- Trial local + choose-plan puede sentirse redundante si el mensaje comercial no aclara el orden (trial sin tarjeta vs checkout por tier).

### Recomendaciones directas

1. Corregir **`DemoFinalCtaBlock`**: enlace real a **`/register`** (con `next`), coherente con flotante.
2. En demo: ocultar o reemplazar **`ScheduleDemoButton`** por CTA a registro (o flag de producto).
3. Alinear flotante: destino **`/register`** y opcional copy por **`usePathname()`**.
4. Extender **`DemoRouteConversionCopy`** a rutas de alto uso real (analytics).
5. Disclaimer corto: datos simulados / límites reales según plan elegido.

---

## Referencias de archivos clave

### Backend

- `backend/src/modules/organizations/services/organizations.service.ts` — creación org + `trialEndsAt`
- `backend/src/modules/organizations/routes/organizations.routes.ts` — `POST /`, `complete-onboarding`
- `backend/src/core/plans/ensureActiveSubscription.ts` — acceso suscripción/trial
- `backend/src/core/plans/plan.service.ts`, `planGuard.ts` — límites de plan
- `backend/src/modules/billing/*` — Stripe checkout, portal, webhook, confirm-session

### Frontend

- `frontend/src/app/register/page.tsx`, `frontend/src/app/onboarding/step-1/page.tsx`, `frontend/src/app/onboarding/choose-plan/page.tsx`
- `frontend/src/middleware.ts` — gates org/onboarding/suscripción
- `frontend/src/app/demo/layout.tsx`, `frontend/src/components/demo/DemoFloatingCTA.tsx`
- `frontend/components/demo/demoConversionCopy.tsx` — copy por ruta + `DemoFinalCtaBlock`
- `frontend/components/layout/AppShell.tsx` — `DemoRouteConversionCopy`, banners
- `frontend/components/ui/Topbar.tsx` — `ScheduleDemoButton`, plan badge
- `frontend/hooks/useUserPlan.ts` — `DEMO_FULL_UNLOCK_PLAN`
- `frontend/hooks/useUserRole.ts` — sesión demo sintética
- `frontend/components/billing/BillingSuccessFlow.tsx` — post-checkout

### Documentación existente

- `docs/system-audit/06-billing-system.md`
- `docs/system-audit/14-plan-limits-subscription-audit.md`

---

*Fin del documento consolidado.*
