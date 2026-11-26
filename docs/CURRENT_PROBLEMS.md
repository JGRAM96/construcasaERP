# Problemas y brechas actuales

Lista orientada a continuidad de desarrollo. Donde algo no está en código, se indica como brecha observada desde el diseño actual.

## 1. CSP y Stripe

En el repositorio, **`frontend/next.config.ts`** no define cabeceras **CSP**.  
**Riesgo:** al introducir **Content-Security-Policy** estricta (u otras políticas en hosting), **Stripe Checkout / elementos embebidos** suelen requerir dominios y a veces reglas para estilos (`unsafe-inline` o hashes).  
**Estado:** problema típico al endurecer seguridad; validar en staging con la misma política que producción.

## 2. Acceso sin pago (modelo SaaS incompleto)

- **`attachOrganizationId`** crea org **BASIC** automáticamente; el usuario puede operar dentro de los límites BASIC sin pasar por Stripe.
- Los **guards de plan** se basan en **`Organization.planType`** y **`PlanDefinition`**, no en exigir **`subscriptionStatus === 'active'`** de forma global.

## 3. Nombre de empresa basado en email

En auto-create (`organization.middleware.ts`), el nombre es **`Empresa de ${userEmail}`**, con email del JWT o placeholder **`sync-…@users.internal`**.  
No hay paso de onboarding que pida **razón social** o nombre comercial.

## 4. Onboarding ausente

No hay flujo dedicado en el código documentado aquí que, tras el primer login, guíe: nombre de empresa, invitación de equipo, elección de plan. El estado “listo para trabajar” llega con org por defecto.

## 5. Enforcement débil de suscripción

- **`subscriptionStatus`** y **`currentPeriodEnd`** se cargan en **`OrganizationPlanContext`** pero los **`planGuard*`** no comprueban de forma centralizada que exista suscripción paga vigente.
- Cancelación vía webhook rebaja a **BASIC** en **`applySubscriptionCanceled`**, pero no hay un “paywall” global previo a usar la app más allá de los límites del plan almacenado.

## 6. Otros hallazgos documentados en repo

- **`docs/AUDIT_REPORT.md`**: p. ej. **`POST /organizations/:id/upgrade-plan`** en no-producción puede fijar plan sin Stripe; riesgo si se expone mal.
- Sincronización Stripe ↔ BD dependiente de webhooks y configuración de **`STRIPE_PRICE_*`**.
