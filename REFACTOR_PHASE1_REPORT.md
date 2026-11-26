# TUVIA — Refactor Phase 1 Report

**Fecha:** Marzo 2026  
**Objetivo:** Extraer infraestructura compartida en `src/core/`  
**Estado:** ✅ Completado

---

## 1. Files Moved

| Origen | Destino |
|--------|---------|
| `src/middleware/auth.middleware.ts` | `src/core/auth/auth.middleware.ts` |
| `src/lib/prisma.ts` | `src/core/db/prisma.ts` |
| `src/middleware/ensureUserPlan.ts` | `src/core/plans/ensureUserPlan.ts` |
| `src/middleware/planGuard.ts` | `src/core/plans/planGuard.ts` |

**Archivos eliminados (después de migrar):**
- `src/middleware/auth.middleware.ts`
- `src/middleware/ensureUserPlan.ts`
- `src/middleware/planGuard.ts`
- `src/lib/prisma.ts`

---

## 2. Nueva estructura

```
src/core/
├── auth/
│   └── auth.middleware.ts
├── db/
│   └── prisma.ts
└── plans/
    ├── ensureUserPlan.ts
    └── planGuard.ts
```

---

## 3. Imports actualizados

### Rutas (4 archivos)

| Archivo | Import antiguo | Import nuevo |
|---------|----------------|--------------|
| `src/routes/contract.routes.ts` | `../middleware/auth.middleware` | `../core/auth/auth.middleware` |
| | `../middleware/ensureUserPlan` | `../core/plans/ensureUserPlan` |
| | `../middleware/planGuard` | `../core/plans/planGuard` |
| `src/routes/quickContract.routes.ts` | `../middleware/auth.middleware` | `../core/auth/auth.middleware` |
| | `../middleware/ensureUserPlan` | `../core/plans/ensureUserPlan` |
| | `../middleware/planGuard` | `../core/plans/planGuard` |
| `src/routes/legal.routes.ts` | `../middleware/auth.middleware` | `../core/auth/auth.middleware` |
| | `../middleware/ensureUserPlan` | `../core/plans/ensureUserPlan` |
| | `../middleware/planGuard` | `../core/plans/planGuard` |
| `src/routes/user.routes.ts` | `../middleware/auth.middleware` | `../core/auth/auth.middleware` |
| | `../middleware/ensureUserPlan` | `../core/plans/ensureUserPlan` |

### App entry point

| Archivo | Import antiguo | Import nuevo |
|---------|----------------|--------------|
| `src/app.ts` | `./lib/prisma` | `./core/db/prisma` |

### Controladores (4 archivos)

| Archivo | Import antiguo | Import nuevo |
|---------|----------------|--------------|
| `src/controllers/contract.controller.ts` | `../lib/prisma` | `../core/db/prisma` |
| `src/controllers/quickContract.controller.ts` | `../lib/prisma` | `../core/db/prisma` |
| `src/controllers/legal.controller.ts` | `../lib/prisma` (dynamic) | `../core/db/prisma` |
| `src/controllers/user.controller.ts` | `../lib/prisma` | `../core/db/prisma` |

### Servicios (5 archivos)

| Archivo | Import antiguo | Import nuevo |
|---------|----------------|--------------|
| `src/services/contractAssembler.service.ts` | `../lib/prisma` | `../core/db/prisma` |
| `src/services/template.service.ts` | `../lib/prisma` | `../core/db/prisma` |
| `src/services/legalEngine.service.ts` | `../lib/prisma` | `../core/db/prisma` |
| `src/services/clause.service.ts` | `../lib/prisma` | `../core/db/prisma` |
| `src/services/quickContract.service.ts` | `../lib/prisma` | `../core/db/prisma` |

### Core (imports internos)

| Archivo | Import antiguo | Import nuevo |
|---------|----------------|--------------|
| `src/core/plans/ensureUserPlan.ts` | `../lib/prisma` | `../db/prisma` |
| `src/core/plans/planGuard.ts` | `../lib/prisma` | `../db/prisma` |
| | `../types/contractCategory` | `../../types/contractCategory` |

---

## 4. Rutas verificadas

No se han modificado endpoints, paths ni middlewares; solo referencias a módulos.

| Ruta | Middleware chain | Controller |
|------|------------------|-------------|
| `GET /health` | — | (inline) |
| `GET /contracts` | authenticateUser, ensureUserPlan | listContracts |
| `POST /contracts/preview` | authenticateUser, ensureUserPlan, planGuardContracts | previewContract |
| `POST /contracts/generate` | authenticateUser, ensureUserPlan, planGuardContracts | generateContract |
| `GET /quick-contract/form` | — | getQuickContractForm |
| `POST /quick-contract/preview` | authenticateUser, ensureUserPlan, planGuardQuickContract | previewQuickContract |
| `POST /quick-contract/generate` | authenticateUser, ensureUserPlan, planGuardQuickContract | generateQuickContract |
| `GET /legal/options` | authenticateUser, ensureUserPlan, planGuardContracts | getLegalOptions |
| `GET /legal/variables` | — | getLegalVariables |
| `GET /user/plan` | authenticateUser, ensureUserPlan | getUserPlan |

---

## 5. Verificación de build

```bash
cd backend && npm run build
```

**Resultado:** ✅ Éxito (prisma generate + tsc + puppeteer)

---

## 6. Cambios no realizados

- Endpoints de API: sin cambios
- Modelos de base de datos: sin cambios
- Lógica de negocio: sin cambios
- Nombres de funciones: sin cambios
- Carpeta `src/middleware/` eliminada (estaba vacía tras mover archivos)
- Carpeta `src/lib/` eliminada (estaba vacía tras mover prisma)

---

## 7. Próximos pasos sugeridos (Fase 2)

- Crear barrel exports (`index.ts`) en `core/auth`, `core/db`, `core/plans` para simplificar imports
- Extraer módulos de dominio (contratos, legal, quick-contract) en `src/modules/`
