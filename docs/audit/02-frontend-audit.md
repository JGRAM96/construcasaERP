# 02 — Auditoría frontend

**Base:** revisión de `frontend/src/app/`, `frontend/components/`, `frontend/hooks/`.

## Estructura de componentes

- **Páginas:** definidas como `page.tsx` bajo App Router; la zona `(app)` concentra el producto post-login.
- **Componentes reutilizables:** mezcla en `frontend/components/` (UI genérica en `components/ui/`, dominio en `components/orders/`, modales sueltos como `PurchaseModal`, `WorkerDocumentsModal`, etc.).
- **Patrón mixto pedidos de material:** lista y creación en `projects/[id]/orders/page.tsx` con **modal en portal** (`createPortal` → `document.body`) para “Nuevo pedido”, mientras existe también **`/orders/new`** (`orders/new/page.tsx`) que usa `OrderForm` en variante **`mobile`** (página completa). **Dos superficies de UX** para el mismo flujo — riesgo de divergencia y de mantenimiento doble.

## Estado

- **Global implícito:** sesión de usuario y org vía hooks (`useUser`, `useUserRole`) + `apiClient` con cabeceras.
- **Local por pantalla:** la mayoría de páginas usan `useState`/`useEffect` para listas, modales y errores (p. ej. `projects/[id]/orders/page.tsx` con decenas de estados).
- **Props drilling:** moderado; los permisos se consumen con `usePermissions()` / `useUserRole()` en hojas en lugar de pasar flags profundamente.

## UX y problemas observados

- **Móvil vs escritorio:** ajustes recientes en modal de pedidos (portal, `z-index`, `min-h-[100dvh]`, safe area) muestran que el layout **tuvo que corregirse varias veces** — señal de **falta de componente modal único** reutilizable con contrato claro (overlay, panel, scroll lock).
- **Duplicación de layout:** `OrderForm` mantiene variantes `desktop` | `mobile` (`frontend/components/orders/OrderForm.tsx`) con reglas distintas (barra fija vs sticky en modal), duplicando conceptos de “línea de material”.
- **Renderizado condicional:** errores globales de página vs errores dentro de modales (p. ej. ocultar banner cuando `modalOpen`) — lógica fácil de romper al añadir otro modal.

## Componentes demasiado complejos

- **`projects/[id]/orders/page.tsx`:** mezcla tabla de pedidos, modales de compra/factura/pagos, detalle lateral, eliminación, y modal de creación con portal — **alto riesgo de regresión**.
- **Modales de dominio** (`WorkerDocumentsModal`, etc.): revisar caso a caso si superan ~200–300 líneas; candidatos a dividir en subcomponentes o hooks (`useOrderModals`).

## Patrones repetidos

- **Fetch + loading + error** repetido en páginas en lugar de un hook genérico de recurso (p. ej. `useApiQuery`) unificado.
- **Botones primarios** (`PrimaryButton`) + tablas (`CardContainer`) coherentes, pero **formularios largos** sin esquema de validación compartido en cliente (validación fuerte suele estar en backend).

## Recomendación breve

- Extraer **un `AppModal` o `FullScreenDialog`** (portal + bloqueo de scroll + capas) y migrar modales críticos.
- Unificar **creación de pedido** (modal vs ruta `/orders/new`) o documentar **un solo camino canónico** para el producto.
