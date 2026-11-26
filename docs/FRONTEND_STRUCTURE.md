# TUVIA — Frontend Structure (Technical Documentation)

## Overview

Next.js 15 App Router frontend with React 19, Supabase Auth, multi-tenant organization context, RBAC, and offline-capable API client.

---

## Stack

| Technology | Version/Package | Purpose |
|------------|-----------------|---------|
| Framework | Next.js 15 | App Router, RSC |
| React | 19 | UI |
| Styling | Tailwind CSS | Utility-first CSS |
| Auth | @supabase/ssr | Session, createBrowserClient |
| PWA | @ducanh2912/next-pwa | Service worker, manifest |
| Maps | @react-google-maps/api, leaflet, react-leaflet | Address autocomplete, location picker |
| Utils | class-variance-authority, clsx, tailwind-merge | Styling utilities |
| Icons | lucide-react | Icons |
| Charts | recharts | Dashboard charts |

---

## Directory Structure

```
frontend/
├── app/
│   ├── layout.tsx                 # Root layout (Inter font, metadata)
│   ├── page.tsx                    # Public landing
│   ├── login/page.tsx
│   ├── register/page.tsx
│   └── (app)/                      # Protected route group
│       ├── layout.tsx              # Sidebar, Topbar, auth guard
│       ├── dashboard/
│       │   ├── page.tsx            # Main dashboard
│       │   ├── admin/page.tsx      # Admin dashboard
│       │   ├── compras/page.tsx    # Purchasing dashboard
│       │   └── resident/page.tsx   # Resident dashboard
│       ├── projects/
│       │   ├── page.tsx            # Project list
│       │   └── [id]/
│       │       ├── page.tsx        # Project detail
│       │       ├── edit/page.tsx   # Edit location (map)
│       │       ├── workers/page.tsx
│       │       ├── orders/page.tsx
│       │       ├── attendance/page.tsx
│       │       ├── payroll/page.tsx
│       │       └── subcontracts/page.tsx
│       ├── workers/
│       │   ├── page.tsx            # Worker list
│       │   └── [id]/page.tsx       # Worker detail
│       ├── payroll/
│       │   ├── page.tsx            # Payroll list
│       │   ├── history/page.tsx    # Payroll history
│       │   └── [payrollId]/page.tsx
│       ├── quick-contract/page.tsx
│       ├── contract-builder/page.tsx
│       ├── contracts/page.tsx
│       ├── suppliers/page.tsx
│       └── config/
│           ├── page.tsx
│           ├── permissions/page.tsx
│           ├── users/page.tsx
│           ├── invitations/page.tsx
│           └── contracts/page.tsx  # Custom templates
├── components/
│   ├── ui/                         # Sidebar, Topbar, CardContainer, etc.
│   ├── MaterialAutocomplete.tsx
│   ├── AddressAutocomplete.tsx
│   ├── maps/LocationPicker.tsx
│   ├── PurchaseModal.tsx
│   ├── ContractGenerationModal.tsx
│   ├── PdfPreviewModal.tsx
│   ├── WorkerDocumentsModal.tsx
│   ├── InvitationsPanel.tsx
│   └── OfflineSyncIndicator.tsx
├── lib/
│   ├── apiClient.ts
│   ├── supabaseClient.ts
│   └── offlineQueue.ts
└── hooks/
    ├── useUser.ts
    ├── useUserPlan.ts
    └── useUserRole.ts
```

---

## Routing

### Public Routes

| Path | Page | Description |
|------|------|-------------|
| / | Landing | Public landing |
| /login | Login | Supabase login |
| /register | Register | Supabase signup |

### Protected Routes (app)/(app)

| Path | Page | Description |
|------|------|-------------|
| /dashboard | Main | Default dashboard |
| /dashboard/admin | Admin | Admin dashboard |
| /dashboard/compras | Compras | Purchasing dashboard |
| /dashboard/resident | Resident | Resident dashboard |
| /projects | Projects | Project list |
| /projects/[id] | Project detail | Project overview |
| /projects/[id]/edit | Edit location | Map location picker |
| /projects/[id]/workers | Workers | Project workers |
| /projects/[id]/orders | Orders | Material orders |
| /projects/[id]/attendance | Attendance | Weekly attendance grid |
| /projects/[id]/payroll | Payroll | Project payroll list |
| /projects/[id]/subcontracts | Subcontracts | Subcontract list |
| /workers | Workers | Workers list |
| /workers/[id] | Worker detail | Worker profile |
| /payroll | Payroll | Payroll list |
| /payroll/history | History | Payroll history |
| /payroll/[payrollId] | Payroll detail | Payroll grid |
| /quick-contract | Quick contract | Quick contract form |
| /contract-builder | Contract builder | Advanced contract |
| /contracts | Contracts | User contracts |
| /suppliers | Suppliers | Supplier list |
| /config | Config | Config hub |
| /config/permissions | Permissions | RBAC permissions |
| /config/users | Users | Org users |
| /config/invitations | Invitations | Invitation panel |
| /config/contracts | Config contracts | Custom templates |

---

## Layout Protected (app)/(app)/layout.tsx

- **Auth:** `useUser()` — redirects to `/login` if no user
- **Permissions:** `usePermissions()` — loads RBAC before render
- **Structure:** Sidebar, Topbar, main content, OfflineSyncIndicator
- **Title:** Dynamic page title via `getPageTitle(pathname)`

---

## Dashboards

| Dashboard | Route | Data Source |
|-----------|-------|-------------|
| Main | /dashboard | Projects, summaries |
| Admin | /dashboard/admin | Admin metrics |
| Compras | /dashboard/compras | Orders, approvals |
| Resident | /dashboard/resident | `GET /projects/:id/resident-summary` |

---

## Main Components

| Component | Location | Purpose |
|-----------|----------|---------|
| Sidebar | ui/Sidebar.tsx | Navigation, org switcher |
| Topbar | ui/Topbar.tsx | Title, mobile menu |
| CardContainer | ui/CardContainer.tsx | Card wrapper |
| StatCard | ui/StatCard.tsx | Dashboard stat |
| MaterialAutocomplete | MaterialAutocomplete.tsx | Material search (catalog) |
| AddressAutocomplete | AddressAutocomplete.tsx | Google Places |
| LocationPicker | maps/LocationPicker.tsx | Leaflet map |
| PurchaseModal | PurchaseModal.tsx | Register purchase |
| ContractGenerationModal | ContractGenerationModal.tsx | Contract generation |
| PdfPreviewModal | PdfPreviewModal.tsx | PDF preview |
| WorkerDocumentsModal | WorkerDocumentsModal.tsx | Worker docs |
| InvitationsPanel | InvitationsPanel.tsx | Invite users |
| OfflineSyncIndicator | OfflineSyncIndicator.tsx | Offline queue status |

---

## API Client (lib/apiClient.ts)

- **Auth:** `Authorization: Bearer <Supabase JWT>`
- **Org:** `X-Organization-Id` (from options or context)
- **Base URL:** `NEXT_PUBLIC_API_URL`
- **Methods:** `get`, `post`, `patch`, `put`, `delete`
- **`raw()`:** For blob responses (PDF)
- **Offline:** Queue POST/PUT/PATCH on network error; `OfflineSyncIndicator` shows sync status

---

## Hooks

| Hook | Purpose |
|------|---------|
| useUser | Supabase session, user |
| useUserPlan | contractsUsed, contractsLimit |
| useUserRole | role, organizationId, organizations |
| usePermissions | canCreateOrders, canApproveOrders, etc. |

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| NEXT_PUBLIC_SUPABASE_URL | Yes | Supabase URL |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Yes | Supabase anon key |
| NEXT_PUBLIC_API_URL | Yes | Backend URL |
| NEXT_PUBLIC_GOOGLE_MAPS_API_KEY | No | Google Places |

---

## Multi-Tenant

- Organization selected via Sidebar or `X-Organization-Id`
- `useUserRole` provides `organizationId` and `organizations`
- All project/worker/payroll data scoped by organization
