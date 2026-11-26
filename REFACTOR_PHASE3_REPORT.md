# Refactor Phase 3 — Report

**Date:** March 2026  
**Goal:** Centralize SaaS plan logic into a single service

---

## 1. New Service Created

### `src/core/plans/plan.service.ts`

**Enums:**
```typescript
export enum PlanType {
  FREE = "FREE",
  PLUS = "PLUS",
  PREMIUM = "PREMIUM"
}

export enum ContractCategory {
  QUICK = "quick",
  LABORAL = "laboral",
  OBRA = "obra",
  ADVANCED = "advanced"
}
```

**Class: PlanService**

---

## 2. Methods Implemented

### Method 1: `getContractCategory(contractType?, hasAdvancedClauses?, path?)`

**Rules applied:**
- If `path` contains `/quick-contract` → `QUICK`
- If `hasAdvancedClauses` → `ADVANCED`
- If `contractType` in laboral types (`laboral_indefinido`, `laboral_capacitacion`) → `LABORAL`
- If `contractType` in obra types (`precio_alzado`, `administracion`, `remodelacion`, etc.) → `OBRA`
- Default → `OBRA`

### Method 2: `canAccessCategory(plan, category)`

**Rules:**
- **FREE:** allow QUICK, LABORAL; deny OBRA, ADVANCED
- **PLUS:** allow QUICK, LABORAL, OBRA; deny ADVANCED
- **PREMIUM:** allow all

### Method 3: `checkQuickLimit(plan, used, limit)`

**Rules:**
- **FREE:** returns `used < limit` (false if limit exceeded)
- **PLUS / PREMIUM:** always returns true

---

## 3. PlanGuard Simplified

### `src/core/plans/planGuard.ts`

**Before:** Inline logic with `ContractCategory` and `getContractCategory` from `types/contractCategory.ts`.

**After:** Delegates to `PlanService`:

- `PlanService.getContractCategory(contractType, hasSelectedClauseCodes, req.originalUrl)` — resolves category
- `PlanService.canAccessCategory(planType, category)` — checks access
- `PlanService.checkQuickLimit(planType, count, QUICK_LIMIT_FREE)` — checks quick contract limit for FREE

**Notes:**
- Added `planTypeFromDb()` to map Prisma string to `PlanType` enum
- planGuardContracts: uses `canAccessCategory` then `checkQuickLimit` for QUICK + FREE
- planGuardQuickContract: uses `canAccessCategory` and `checkQuickLimit` with DB count for current month

---

## 4. Files Modified

| File | Change |
|------|--------|
| `src/core/plans/plan.service.ts` | **Created** — PlanService with enums and methods |
| `src/core/plans/planGuard.ts` | **Refactored** — uses PlanService, removed dependency on `types/contractCategory.ts` |

---

## 5. Verification

- ✅ `npm run build` — Success (exit code 0)
- ✅ No endpoint changes
- ✅ No controller changes
- ✅ No route changes

---

## 6. Dependencies

`types/contractCategory.ts` is no longer used by planGuard. It may still be referenced elsewhere (e.g. other modules). No other files were modified in this phase.
