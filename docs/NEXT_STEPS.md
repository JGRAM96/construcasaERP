# Próximos pasos (plan inmediato)

Roadmap sugerido para el siguiente ciclo de desarrollo, alineado con los problemas descritos en `docs/CURRENT_PROBLEMS.md` y el estado del código.

## FASE 1 — CSP / Stripe

- Definir política CSP (o headers en Next/hosting) compatible con **Stripe** (dominios, scripts, iframes, estilos).
- Probar Checkout end-to-end en staging con CSP activa.

## FASE 2 — Onboarding de empresa

- Tras primer login o antes de usar módulos críticos: capturar **nombre legal/comercial** y persistir en **`Organization.name`** (sustituyendo el default `Empresa de …`).
- Opcional: elegir org si el usuario tiene varias (futuro).

## FASE 3 — Guards por plan

- Revisar coherencia de mensajes vs flags (p. ej. **`subcontractAccess`** en BASIC).
- Añadir guard o política explícita para **`alerts`** si debe alinearse con **`PlanDefinition.alerts`**.

## FASE 4 — Validar `subscriptionStatus` en backend

- Decidir reglas: p. ej. rutas premium requieren `active` o `trialing` además de `planType`.
- Centralizar en un middleware o helper usado tras **`ensureOrganizationPlan`**.

## FASE 5 — UX (modal + bloqueo de features)

- Reflejar en UI los mismos límites que el backend (obras, usuarios, contratos, financiero).
- Modales de upgrade que llamen a **`POST /billing/create-checkout-session`** con el **`priceId`** correcto.

## FASE 6 — Bloqueo opcional sin suscripción

- Modo estricto: impedir uso más allá de trial/gratis según negocio (p. ej. solo lectura o solo org vacía hasta Checkout completado).
- Coordinar con webhooks para no dejar usuarios bloqueados si hay latencia de eventos.

## Referencias

- `docs/ARCHITECTURE.md` — stack y flujo request.
- `docs/AUTH_ORG_FLOW.md` — auto User/org.
- `docs/PLANS_AND_LIMITS.md` — límites y guards.
- `docs/STRIPE_INTEGRATION.md` — Checkout y webhooks.
- `docs/CURRENT_PROBLEMS.md` — brechas actuales.
