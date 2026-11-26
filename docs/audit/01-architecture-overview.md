# 01 — Visión general de arquitectura

**Base:** análisis del código en `frontend/`, `backend/`, `backend/prisma/schema.prisma` (abril 2026).

## Alto nivel

### Frontend (Next.js)

- **App Router** bajo `frontend/src/app/`: rutas públicas (`/`, `/login`), onboarding, y zona autenticada `(app)/` con layout compartido `frontend/src/app/(app)/layout.tsx`.
- **Módulos de producto** por carpeta: `projects/[id]/` (obra, pedidos, asistencia, subcontratos, etc.), `payroll/`, `contracts/`, `config/`, `financial/`, `materials/`, `suppliers/`.
- **Componentes** en `frontend/components/` (modales, UI, flujos de pedidos, etc.) y **hooks** en `frontend/hooks/` (`useUserRole.ts`, etc.).
- **Cliente API:** `frontend/lib/apiClient.ts` hacia el backend Express; la organización activa viaja típicamente como header (alineado con `attachOrganizationId` en backend).

### Backend (Express)

- **Entrada:** `backend/src/app.ts` → `createApp()` en `backend/src/createApp.ts`.
- **Montaje de routers** por prefijo (`/projects`, `/orders`, `/payroll`, `/contracts`, `/organizations`, …) sin un “controller layer” único: cada módulo expone `*.routes.ts` + `*.controller.ts` + `*.service.ts`.
- **Persistencia:** Prisma (`backend/src/core/db/prisma.ts`) con **middleware de scope por organización** (`backend/src/core/db/prismaOrganizationMiddleware.ts`) solo sobre un **subconjunto explícito de modelos** (`Contract`, `Project`, `Worker`, …). **No todos los modelos multi-tenant están en ese Set** (ver auditoría de seguridad y consistencia).
- **Auth:** JWT / Supabase vía `authenticateUser`; contexto de org en `backend/src/core/organizations/organization.middleware.ts` (`attachOrganizationId`).

### Base de datos (Prisma)

- **PostgreSQL** (`datasource` en `schema.prisma`).
- **Multi-tenant:** `Organization`, `OrganizationUser`, `Project` con `organizationId`; entidades de obra (`Worker`, `MaterialOrder` vía `Project`, `Payroll` vía `Project`, `FinancialMovement` con `organizationId` + relación compuesta a `Project`).
- **Duplicidad conceptual:** contratos “genéricos” (`Contract`) vs **contratos laborales por plantilla** (`WorkerContract`, `ContractTemplateCustom`) — dos líneas de producto en el mismo esquema.

## Flujo de datos (UI → API → DB → respuesta)

1. El **frontend** llama al API con credenciales y, cuando aplica, **`X-Organization-Id`** (u org inferida en cliente).
2. **Express** valida usuario, resuelve membresía y adjunta `req.organizationId` / `req.role`.
3. **RBAC** (`requirePermission` en `backend/src/core/middleware/requirePermission.ts`) consulta `RolePermission` **solo si** `RBAC_ENFORCE=true` (o modo log-only). Si no, **no bloquea** (riesgo crítico; ver `04-permissions-security-audit.md`).
4. **Servicios** ejecutan Prisma o SQL acotado: en modelos scoped, el middleware inyecta `organizationId` en `findMany`/`findFirst`/…; en `findUnique`/`update`/`delete` **la documentación en código indica** que el aislamiento debe validarse en servicio/controlador.
5. **Respuesta JSON** hacia el cliente; PDFs vía generación servidor (Playwright/Puppeteer según configuración) y/o URLs de storage.

## Sistemas clave

| Sistema | Ubicación principal | Notas |
|--------|---------------------|--------|
| **Nómina** | `backend/src/modules/construction/payroll/`, `backend/src/modules/payroll/services/payrollReceipt.service.ts` | PDFs combinados, cola en memoria, sincronización ledger |
| **Pedidos (materiales)** | `backend/src/modules/construction/material-orders/` | Compras, facturas, pagos a proveedor enlazados al pedido |
| **Contratos** | `backend/src/modules/contracts/`, `quick-contract/`, plantillas laborales | Varias rutas de generación; permisos `contracts` separados |
| **PDF** | `backend/src/modules/pdf/` (`pdfPlaywright.service.ts`, `pdfBrowser.ts`, `pdfHtml.ts`) | Concurrencia con `p-limit`; navegador compartido |
| **Auth y RBAC** | `core/auth/`, `core/middleware/requirePermission.ts`, `modules/permissions/`, seed `backend/src/scripts/seedRolePermissions.ts` | Matriz por rol/recurso en BD |

## Acoplamientos y dependencias ocultas

- **RBAC ↔ variable de entorno:** el comportamiento efectivo de seguridad depende de `RBAC_ENFORCE` no inferible solo leyendo rutas.
- **Payroll ↔ contratos:** `payroll.controller.ts` consulta `RolePermission` para `contracts` en flujos internos (`memberCanCreateContracts`) — lógica duplicada con el middleware de rutas.
- **PDF ↔ proceso global:** un singleton de navegador (`pdfBrowser.ts`) compartido por todas las peticiones PDF — acoplamiento de carga y fallos entre features.
- **Storage firmado ↔ cualquier URL:** `POST /storage/signed-url` no recibe `organizationId` en la ruta; la política es por bucket/host parseado, no por fila de negocio (ver auditoría de seguridad).
