# 03 — Auditoría backend

**Base:** `backend/src/createApp.ts`, módulos bajo `backend/src/modules/`, `backend/src/core/`.

## Controller → servicio

- **Patrón habitual:** `*.routes.ts` encadena middlewares (`authenticateUser` → `attachOrganizationId` → planes/suscripción → `requirePermission` → handler en `*.controller.ts` que delega en `*.service.ts`).
- **Inconsistencia:** no todos los endpoints pasan por el mismo subconjunto de middlewares; **storage** (`/storage/signed-url`) solo usa `authenticateUser` — sin org explícita en la firma de la ruta.

## Distribución de lógica de negocio

- **Servicios** (`orders.service.ts`, `payroll.service.ts`, etc.) concentran reglas y Prisma.
- **Controladores** a menudo hacen validación mínima de body/query (p. ej. `orders.controller.ts` itera ítems manualmente) y mapeo de errores a HTTP.
- **Lógica duplicada:** comprobaciones de `req.organizationId` repetidas en casi cada handler; no hay helper tipo `requireOrg(req, res)` unificado (solo patrones copiados).

## Capa de validación

- **No hay framework único** (p. ej. Zod) visible en los controladores revisados: validación **ad hoc** con `typeof`, bucles y mensajes en inglés/español mezclados (p. ej. `"At least one item is required"` en `orders.controller.ts`).
- **Riesgo:** campos opcionales mal tipados en `req.body` y respuestas 500 en lugar de 400 ante payloads raros.

## Manejo de errores

- **`apiErrorHandler`** global (`backend/src/core/http/errorMiddleware.ts`) tras los routers.
- **Servicios** lanzan errores de dominio (p. ej. `PayrollLedgerInconsistencyError` manejado explícitamente en `payroll.controller.ts` con 409).
- **Inconsistencia:** algunos controladores hacen `console.error` + JSON genérico 500; otros devuelven mensajes legibles vía `getReadableErrorMessage`.

## Controladores “gordos”

- **`payroll.controller.ts`:** archivo muy grande (órdenes de magnitud >500 líneas en inspección parcial) — mezcla handlers HTTP, normalización de rol para permisos de contrato, y orquestación de recibos/PDF — **candidato firme a extracción**.

## Lógica duplicada

- **Permisos de contrato en nómina:** `memberCanCreateContracts` en `payroll.controller.ts` vs `requirePermission('contracts', …)` en rutas — dos fuentes de verdad si cambia la matriz RBAC.
- **Verificación de acceso a proyecto:** patrones similares en `orders.service.ts` (`verifyProjectAccess`, `getOrderWithProjectAccess`) — bien centralizado en ese módulo; otros módulos deben revisarse para el mismo rigor.

## Abstracciones faltantes

- **Capa de validación** compartida (DTOs + esquemas).
- **Helpers HTTP** para respuestas 403/404 consistentes con códigos de error (`backend/src/core/http/errorCodes.ts` existe — uso no uniforme en todos los controladores).
- **Separación testeable** de “caso de uso” vs Express (pocos handlers son funciones puras invocables desde tests sin mock de `Request`).
