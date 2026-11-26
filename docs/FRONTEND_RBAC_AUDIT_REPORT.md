# Frontend RBAC Audit Report

**Date:** 2025-03-15  
**Scope:** Permission system for order status buttons, delete project, organization users, approval UI  
**Backend:** Not modified (audit only)

---

## 1. API Request Verification

### GET /permissions/me

| Check | Status | Details |
|-------|--------|---------|
| Request executed | ✅ | `apiClient.get("/permissions/me")` in `usePermissions` useEffect |
| Response stored | ✅ | `setApiPerms(data.permissions ?? [])` |
| When called | Conditional | Only when `!loading && role` (both must be truthy) |
| X-Organization-Id | ⚠️ **NOT SENT** | Frontend never passes `organizationId` to the API |

**Trigger condition:**
```javascript
useEffect(() => {
  if (loading || !role) return;  // Never calls API if role is null
  apiClient.get(...).then(data => setApiPerms(data.permissions ?? []))
}, [loading, role]);
```

**Potential issue:** If `role` is `null` (user has no organizations, or useUserRole error), the API is **never called** and `apiPerms` stays `[]`, resulting in fallback flags.

---

## 2. Debug Logs Added

Temporary logs in `frontend/hooks/useUserRole.ts`:

```javascript
// In permissionsToFlags:
console.log("[RBAC] API response (raw perms)", perms);

// In usePermissions:
console.log("[RBAC] Computed permissions", {
  role, apiPermsLength, canDeleteProjects, canApproveOrders,
  canEditOrganization, canManagePayroll, ...flags
});
```

**How to use:** Open browser DevTools console. Navigate to any app page. Look for `[RBAC]` logs. Verify:
- `API response (raw perms)` shows the array from backend
- `Computed permissions` shows the final flag values

---

## 3. Permission Mapping by Resource

### Backend resources (RolePermission table):
- `projects`, `workers`, `attendance`, `orders`, `payroll`, `reports`, `contracts`, `organization`

### Frontend mapping (permissionsToFlags):

| UI flag | Backend resource | Field | Example |
|---------|------------------|-------|---------|
| canDeleteProjects | `projects` | canDelete | `proj?.canDelete ?? fallback` |
| canApproveOrders | `orders` | canApprove | `ord?.canApprove ?? fallback` |
| canEditOrganization | `organization` | canEdit | `org?.canEdit ?? fallback` |
| canManagePayroll | `payroll` | canCreate \|\| canEdit \|\| canDelete | `(py?.canCreate \|\| py?.canEdit \|\| py?.canDelete) ?? fallback` |
| canCreateOrders | `orders` | canCreate | `ord?.canCreate ?? fallback` |

**Resource name matching:** ✅ Correct. Frontend uses `get("projects")`, `get("orders")`, `get("organization")`, `get("payroll")` — exact matches to backend.

---

## 4. Fallback Logic

### Rule: `??` (nullish coalescing)
- `undefined` or `null` on left → use right (fallback)
- `false` on left → **keep false** (fallback not used)

### Examples:
```javascript
canDeleteProjects: proj?.canDelete ?? fallback.canDeleteProjects
// If proj undefined → fallback
// If proj.canDelete === false → keeps false (correct)
// If proj.canDelete === true → keeps true (correct)

canApproveOrders: ord?.canApprove ?? fallback.canApproveOrders
// Same logic
```

**Fallback does NOT override API values:** ✅ Correct. When API returns a record with explicit `canDelete: true` or `canDelete: false`, that value is used.

---

## 5. Root Cause Analysis — Why UI Is Hidden

### Likely cause 1: `role` is null
- **When:** User has no organizations, or `/organizations/me` fails
- **Effect:** `if (loading || !role) return` → API never called → `apiPerms = []` → fallback used with `role = null`
- **Fallback for role null:** `canDeleteProjects: false`, `canApproveOrders: false`, `canEditOrganization: false`

### Likely cause 2: devRole override (localStorage)
- **Key:** `devRole`
- **Effect:** `getEffectiveRole(sessionRole)` returns localStorage value if set to `"admin" | "residente" | "compras"`
- **If devRole = "residente":** Even when session role is admin, effective role becomes residente
- **Fallback for residente:** `canDeleteProjects: false`, `canApproveOrders: false`, `canEditOrganization: false`
- **Action:** Check DevTools console for `[RBAC] Computed permissions` → if `role: "residente"` and you expect admin, clear `localStorage.removeItem("devRole")` and refresh

### Likely cause 3: API returns empty or fails
- **When:** `/permissions/me` fails (network, 403, wrong URL)
- **Effect:** `.catch(() => setApiPerms([]))` → `apiPerms = []` → `perms.length === 0` → fallback used
- **Check:** `[RBAC] API response (raw perms)` — if `[]`, API either failed or returned no data

### Likely cause 4: API URL misconfiguration
- **apiClient base:** `NEXT_PUBLIC_API_URL || "http://localhost:3000"`
- **Backend default port:** 10000 (`app.listen(PORT, ...)`)
- **If NEXT_PUBLIC_API_URL not set:** Requests go to `localhost:3000` (Next.js) instead of backend `localhost:10000`
- **Action:** Ensure `.env.local` has `NEXT_PUBLIC_API_URL=http://localhost:10000` (or your backend URL)

### Likely cause 5: X-Organization-Id not sent
- **Current:** `apiClient.get("/permissions/me")` — no options
- **Backend:** `attachOrganizationId` uses `X-Organization-Id` or falls back to first org
- **If user has multiple orgs:** Role could be from wrong org
- **Fix:** Pass `organizationId` from `useUserRole`:
  ```javascript
  const { role, loading, organizationId } = useUserRole(organizationId);
  apiClient.get("/permissions/me", organizationId ? { organizationId } : undefined)
  ```

---

## 6. UI Rendering Conditions Verified

| Element | File | Condition | Flag |
|---------|------|-----------|------|
| Order status buttons | orders/page.tsx | `canApproveOrders && NEXT_STATUS[o.status]` | canApproveOrders |
| Delete project button | projects/[id]/page.tsx | `canDeleteProjects` | canDeleteProjects |
| Usuarios link (config) | config/page.tsx | `isAdmin \|\| canEditOrganization` | canEditOrganization |
| Config/users page | config/users/page.tsx | `canEditOrganization` (guard) | canEditOrganization |
| Approval actions | orders/page.tsx | `canApproveOrders` | canApproveOrders |

**Conditions are correct.** Flags are passed from `usePermissions()` and used as documented.

---

## 7. Recommendations

1. **Verify API URL:** Set `NEXT_PUBLIC_API_URL` to backend (e.g. `http://localhost:10000`).
2. **Check devRole:** If testing with role switcher, ensure `devRole` is `"admin"` when you expect admin UI, or clear it.
3. **Pass organizationId to /permissions/me:** Use `organizationId` from `useUserRole` so backend uses the correct org context.
4. **Use debug logs:** Run app, check `[RBAC]` console output to see raw API response and computed flags.
5. **Handle empty orgs:** If user has no orgs, consider redirecting to onboarding instead of silently showing restricted UI.

---

## 8. Summary Table

| Issue | Severity | Fix |
|-------|----------|-----|
| devRole overrides session role | High | Clear devRole or set to "admin" when testing admin features |
| API URL may point to wrong port | High | Set NEXT_PUBLIC_API_URL correctly |
| organizationId not sent to /permissions/me | Medium | Pass options to apiClient.get |
| API not called when role is null | Medium | Ensure user has at least one organization |
| API fail → empty perms → fallback | Medium | Check network tab and backend logs |
