# Tuvia CRM — Frontend UI

## Overview

- **Framework**: Next.js 15 (App Router)
- **Styling**: TailwindCSS
- **Auth**: Supabase Auth, JWT in apiClient

---

## Dashboards per Role

### Admin

- **Route**: `/dashboard/admin`
- **Features**: Project charts (budget vs cost, time, estimations), payroll list, orders, stats
- **Charts**: Recharts PieChart (no Tooltip — removed due to typing issues)
- **Permissions**: Full access

### Residente

- **Route**: `/dashboard/resident`
- **Features**: Projects as resident, estimations, resident summary
- **Permissions**: Limited to assigned projects

### Compras

- **Route**: `/dashboard/compras`
- **Features**: Orders, approvals
- **Permissions**: Orders, approve orders

---

## Key Pages

| Route | Description |
|-------|-------------|
| /projects | List projects |
| /projects/[id] | Project dashboard (budget, nav cards) |
| /projects/[id]/workers | Workers assigned to project |
| /projects/[id]/attendance | Attendance grid (Mon–Sat) |
| /projects/[id]/orders | Material orders |
| /projects/[id]/subcontracts | Subcontracts + payments |
| /projects/[id]/edit | Edit project (location, dates) |
| /payroll | Payroll list + generate |
| /payroll/[payrollId] | Payroll grid (Excel-like), edit items |
| /workers | Workers list |
| /config | Organization, users, permissions, contracts |
| /suppliers | Suppliers |

---

## Payroll Grid

- **Excel-like**: Editable rows for daysWorked, bonus, discount, infonavit, imss
- **PATCH** on blur or save button
- **Bulk actions**: Receipts, contracts

---

## Charts (Recharts)

- **PieChart**: Budget vs cost, time, estimations
- **Tooltip**: Removed to fix TypeScript errors (Recharts `formatter` typing)
- **Utils**: `tooltipFormatters.ts` exists but not used in charts

---

## Known UI Constraints

1. **Recharts Tooltip**: Removed; charts work without tooltips
2. **Decimal display**: Frontend uses `Number()` or `toNumber()` for decimals
3. **Organization switcher**: `X-Organization-Id` header; user must select org
4. **Permissions**: UI hides elements based on `usePermissions()` (role + API)
