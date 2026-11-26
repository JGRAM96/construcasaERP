# 11 — Landing page

## Estructura

- **Entrada:** `frontend/src/app/page.tsx` renderiza `LandingHome`.
- **Composición:** `frontend/components/landing/LandingHome.tsx`:
  1. `LandingNav` — logo, anclas `#como-funciona`, `#precios`, login, WhatsApp.
  2. `LandingHero` — H1, subtítulo, CTA WhatsApp + link ancla, mock `FinancialDashboardMock`.
  3. `ProblemSection` — grid de dolores.
  4. `HowItWorks` — 4 pasos + CTA WhatsApp.
  5. `SocialProof` — caso estudio (antes/después).
  6. `LandingPricing` — 3 planes, tabla comparativa, CTAs WhatsApp.
  7. `Offer` — oferta lanzamiento.
  8. `FAQSection` — acordeón.
  9. `LandingFooter` — links login/registro/WhatsApp.
  10. `WhatsAppFloatingButton` — FAB fijo.

## Componentes clave

- **Hero:** `LandingHero.tsx` — `WHATSAPP_URL` desde `landingConstants.ts`.
- **Pricing:** `LandingPricing.tsx` — planes hardcodeados alineados comentario con `plan.service` (precios MXN).
- **CTA:** mayoría enlaces externos `wa.me` con texto pre-rellenado.

## Funnel implementado

1. Tráfico → landing.
2. Conversión principal → **WhatsApp** (no hay signup en hero).
3. Secundario → `#como-funciona`, `#precios`.
4. Footer → `/login`, `/register`.

## Estrategia de conversión (implementada en UI)

- Múltiples puntos de contacto WhatsApp (nav, hero, secciones, FAB).
- Prueba social en componente dedicado.
- FAQ para objeciones.
- Sin formulario de demo en la landing home (el API `/demo-request` existe para otros puntos de entrada).

## SEO / meta

- `frontend/lib/siteMetadata.ts` — título, descripción, `SITE_URL` para OG (requiere `NEXT_PUBLIC_SITE_URL` en prod).
