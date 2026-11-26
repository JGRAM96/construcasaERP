# 08 — UX y producto

**Base:** rutas en `frontend/src/app/(app)/`, componentes citados en auditorías previas del repo y en código reciente (`orders/page.tsx`, `OrderForm`, `/orders/new`).

## Flujo: crear pedido

- **Dos entradas:** modal en lista de pedidos de obra (`projects/[id]/orders`) y página dedicada `orders/new` con layout tipo app móvil.
- **Fricción:** el usuario puede no entender por qué existen **dos experiencias**; mantenimiento doble de `OrderForm` (variantes desktop/mobile).
- **Mejora de producto:** un solo flujo canónico o diferenciar claramente (p. ej. “modo rápido” vs “pantalla completa”) en copy, no solo en implementación.

## Flujo: generar nómina

- Backend con muchos endpoints (`payroll.routes.ts`) y controlador grande — la UI probablemente expone semanas, recibos, PDFs combinados y advertencias de contratos.
- **Fricción probable:** tiempo de espera en PDFs grandes; necesidad de **feedback** de progreso (polling de jobs ya contemplado en servicios de recibos — validar que la UI lo muestre siempre).

## Flujo: contratos

- Rutas bajo `/contracts`, `/config/contracts`, generación desde plantillas y quick-contract.
- **Fricción:** varios conceptos de “contrato” (legacy vs laboral por plantilla) — riesgo de **confusión de menú** si la IA o documentación no unifican términos.

## Problemas transversales de UX (código)

- **Errores:** mensajes mezclados EN/ES en API (`orders.controller.ts`) vs español en UI.
- **Móvil:** modales complejos (pedidos) requirieron portal, safe-area y scroll lock — señal de **deuda UX** hasta que exista un sistema de modales único.
- **Permisos en UI:** dependen de datos de `usePermissions`; si backend no fuerza RBAC, la UI puede mostrar/ocultar botones **sin** garantía real (doble problema producto + seguridad).

## Funcionalidades ausentes (inferidas, no supuestas)

- No se auditaron todas las páginas; “faltante” debe validarse con roadmap. A nivel código, la **duplicación de flujos** de pedido es el ejemplo más claro de **oportunidad de consolidación**.
