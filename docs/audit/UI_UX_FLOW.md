# Tuvia — UI / UX Flow (Audit)

Describes **actual user-facing behavior** at a high level. Routes are **frontend** paths under the Next.js app unless noted.

---

## Global

- **Auth**: Supabase session; API calls send **Bearer** token and **X-Organization-Id** when user has an org (from `useUserRole` / settings).
- **Config** (`/config`): org list, create org, **export org JSON**, **delete org** (confirmation + type org name), links to users/permissions/contracts settings.
- **Navigation**: role-aware links (admin sees more config links).

---

## Admin dashboard (`/dashboard/admin`)

- **Financial / project overview**: charts and summaries driven by **reports** + projects data (costs, materials, payroll, subcontracts).
- **Drill-down**: user may navigate to project sections from widgets (behavior depends on current implementation).
- **Intent**: single pane for **admin / compras**-style oversight.

---

## Residente dashboard (`/dashboard/resident`)

- **Project-scoped**: resident sees assigned project(s) summary (**resident-summary** API).
- **Lighter permissions**: emphasis on field operations (attendance, orders creation, etc.)—exact cards depend on **RBAC** flags in frontend hooks.
- **Difference from admin**: fewer org-wide lists; numbers may **not match** admin dashboard aggregations (see `KNOWN_ISSUES.md`).

---

## Compras dashboard (`/dashboard/compras`)

- Focus on **material orders** pipeline (create → approve → purchase / invoice).
- Entry from dashboard into **project → orders** flows.

---

## Payroll screen (`/payroll`)

- Lists **payrolls** for latest week(s) per project; collapsible **project** sections.
- **Edit mode** (explicit): user must click **Editar** to change days, bonuses, discounts, INFONAVIT, IMSS; **Cancelar** resets; **Guardar** persists and **refetches** server state.
- **Selection**: checkboxes for **PDF receipts** and **labor contract generation** (modal).
- **Contract modal**: choose template/type, per-worker overrides → **generate** → success dialog: **Descargar / Ver** (public URL) + **in-app PDF preview**; requires stored URL for cloud buttons.
- **Mobile**: horizontal scroll on tables; sticky total bar; touch targets on inputs—**usable but dense**.

---

## Projects (`/projects`, `/projects/[id]`)

- **Project detail**: tabs/sections for edit, **workers**, **attendance**, **payroll** entry points, **orders**, **subcontracts**, **estimations** (depending on layout).
- **Workers**: list, assign/unassign, link to **documents** modal.
- **Orders / materials**: table of orders, status badges, actions to approve / add invoice (role-dependent).

---

## Contracts modal (payroll)

- See payroll section: opens **ContractGenerationModal**, calls **`/contracts/bulk`**, then success UI.
- **Plan limits** may apply (plan guard on API).

---

## Config — users / permissions / contract templates

- **`/config/users`**: invite, roles, remove users (server enforces `organization` permissions).
- **`/config/permissions`**: matrix of role × resource (admin).
- **`/config/contracts`**: custom HTML templates for labor bulk.

---

## Mobile behavior

- **Responsive** layouts on dashboards and payroll (scroll, stacked buttons).
- **PDF**: opens in new tab or in-app modal; iOS/Android browser differences apply.
- **No native app**: browser/PWA only; offline queue may exist for some writes (see `apiClient` / queue docs).

---

## Error / empty states

- **403**: often “no permission” — may feel like broken UI if button still visible.
- **Empty payroll**: CTA to **generate** payroll for project/week.
- **No org**: config prompts to **create organization**.

---

## Audit hints

- Compare **button visibility** (frontend `usePermissions`) with **`/permissions/me`** and route `requirePermission` for each critical action.
- Walk **one full payroll cycle** and **one order cycle** in UI while capturing **network** tab for API sequence.
