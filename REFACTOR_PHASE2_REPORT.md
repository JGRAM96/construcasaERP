# REFACTOR FASE 2 — Informe Técnico

**Proyecto:** TUVIA / d-gen-cont  
**Fecha:** Marzo 2026  
**Objetivo:** Reorganización modular del backend (solo estructura de carpetas)

---

## 1. Archivos movidos

### Módulo CONTRACTS
| Origen | Destino |
|--------|---------|
| `src/controllers/contract.controller.ts` | `src/modules/contracts/controllers/contract.controller.ts` |
| `src/routes/contract.routes.ts` | `src/modules/contracts/routes/contract.routes.ts` |
| `src/services/contractAssembler.service.ts` | `src/modules/contracts/services/contractAssembler.service.ts` |
| `src/services/template.service.ts` | `src/modules/contracts/services/template.service.ts` |

### Módulo QUICK-CONTRACT
| Origen | Destino |
|--------|---------|
| `src/controllers/quickContract.controller.ts` | `src/modules/quick-contract/controllers/quickContract.controller.ts` |
| `src/routes/quickContract.routes.ts` | `src/modules/quick-contract/routes/quickContract.routes.ts` |
| `src/services/quickContract.service.ts` | `src/modules/quick-contract/services/quickContract.service.ts` |

### Módulo LEGAL
| Origen | Destino |
|--------|---------|
| `src/controllers/legal.controller.ts` | `src/modules/legal/controllers/legal.controller.ts` |
| `src/routes/legal.routes.ts` | `src/modules/legal/routes/legal.routes.ts` |
| `src/services/legalEngine.service.ts` | `src/modules/legal/services/legalEngine.service.ts` |
| `src/services/clause.service.ts` | `src/modules/legal/services/clause.service.ts` |

### Módulo USER
| Origen | Destino |
|--------|---------|
| `src/controllers/user.controller.ts` | `src/modules/user/controllers/user.controller.ts` |
| `src/routes/user.routes.ts` | `src/modules/user/routes/user.routes.ts` |

### Módulo PDF
| Origen | Destino |
|--------|---------|
| `src/services/pdf.service.ts` | `src/modules/pdf/services/pdf.service.ts` |
| `src/services/pdfPlaywright.service.ts` | `src/modules/pdf/services/pdfPlaywright.service.ts` |

---

## 2. Imports actualizados

### app.ts
- `./routes/contract.routes` → `./modules/contracts/routes/contract.routes`
- `./routes/legal.routes` → `./modules/legal/routes/legal.routes`
- `./routes/quickContract.routes` → `./modules/quick-contract/routes/quickContract.routes`
- `./routes/user.routes` → `./modules/user/routes/user.routes`

### Módulos → core/
Cada módulo usa rutas relativas para `core`:
- `../../../core/auth/auth.middleware`
- `../../../core/plans/ensureUserPlan`
- `../../../core/plans/planGuard`
- `../../../core/db/prisma`

### Módulo contracts
- Controller: `../services/contractAssembler.service`, `../../pdf/services/pdf.service`, `../../../core/db/prisma`
- Services: `../../../core/db/prisma`, `./template.service`

### Módulo quick-contract
- Controller: `../services/quickContract.service`, `../../pdf/services/pdf.service`, `../../../core/db/prisma`
- Service: `../../../core/db/prisma`

### Módulo legal
- Controller: `../services/legalEngine.service`, `../../../core/db/prisma` (dynamic import)
- Services: `../../../core/db/prisma`

### Módulo user
- Controller: `../../../core/db/prisma`
- Routes: `../controllers/user.controller`, `../../../core/auth/auth.middleware`, `../../../core/plans/ensureUserPlan`

### Módulo pdf
- pdf.service: `./pdfPlaywright.service` (dynamic import)
- pdfPlaywright.service: sin imports internos del proyecto

---

## 3. Rutas verificadas

| Método | Path | Módulo | Estado |
|--------|------|--------|--------|
| GET | /health | app.ts | ✅ Sin cambios |
| GET | /contracts | contracts | ✅ Sin cambios |
| POST | /contracts/preview | contracts | ✅ Sin cambios |
| POST | /contracts/generate | contracts | ✅ Sin cambios |
| GET | /quick-contract/form | quick-contract | ✅ Sin cambios |
| POST | /quick-contract/preview | quick-contract | ✅ Sin cambios |
| POST | /quick-contract/generate | quick-contract | ✅ Sin cambios |
| GET | /legal/options | legal | ✅ Sin cambios |
| GET | /legal/variables | legal | ✅ Sin cambios |
| GET | /user/plan | user | ✅ Sin cambios |

---

## 4. Controladores verificados

| Controlador | Ubicación | Funciones exportadas |
|-------------|-----------|----------------------|
| contract.controller | modules/contracts/controllers/ | listContracts, previewContract, generateContract |
| quickContract.controller | modules/quick-contract/controllers/ | getQuickContractForm, previewQuickContract, generateQuickContract |
| legal.controller | modules/legal/controllers/ | getLegalOptions, getLegalVariables |
| user.controller | modules/user/controllers/ | getUserPlan |

---

## 5. Estructura final

```
src/
├── app.ts
├── core/
│   ├── auth/auth.middleware.ts
│   ├── db/prisma.ts
│   └── plans/
│       ├── ensureUserPlan.ts
│       └── planGuard.ts
├── modules/
│   ├── contracts/
│   │   ├── controllers/contract.controller.ts
│   │   ├── routes/contract.routes.ts
│   │   └── services/
│   │       ├── contractAssembler.service.ts
│   │       └── template.service.ts
│   ├── quick-contract/
│   │   ├── controllers/quickContract.controller.ts
│   │   ├── routes/quickContract.routes.ts
│   │   └── services/quickContract.service.ts
│   ├── legal/
│   │   ├── controllers/legal.controller.ts
│   │   ├── routes/legal.routes.ts
│   │   └── services/
│   │       ├── legalEngine.service.ts
│   │       └── clause.service.ts
│   ├── user/
│   │   ├── controllers/user.controller.ts
│   │   └── routes/user.routes.ts
│   └── pdf/
│       └── services/
│           ├── pdf.service.ts
│           └── pdfPlaywright.service.ts
├── types/
│   ├── contractCategory.ts
│   └── express.d.ts
├── templates/
│   └── contractTemplate.html
└── services/
    └── ai.service.ts
```

---

## 6. Build

```
npm run build
```
- ✅ prisma generate — OK
- ✅ tsc — OK
- ✅ puppeteer — OK

**Exit code: 0**

---

## 7. No modificado (según especificación)

- Endpoints API
- Lógica de negocio
- Uso de Prisma
- Nombres de controladores y servicios
- Rutas HTTP
