# 10 — Frontend (app)

## Next.js

- **Versión:** Next 15, React 19 (`frontend/package.json`).
- **App Router:** `frontend/src/app/`
  - `(app)/` — aplicación autenticada (layout con Sidebar, Topbar).
  - `page.tsx` en raíz — landing (`LandingHome`).
  - `login/`, `register/`, `onboarding/`, `billing/success`, `accept-invite`, etc.

## Rutas principales (app shell)

Definidas en uso real bajo `src/app/(app)/`:

| Ruta | Uso |
|------|-----|
| `/dashboard`, `/dashboard/admin`, `/dashboard/resident`, `/dashboard/compras` | Tableros por rol |
| `/projects`, `/projects/[id]`, `.../workers`, `.../attendance`, `.../orders`, `.../subcontracts`, `.../edit` | Obra |
| `/workers`, `/workers/new`, `/workers/[id]` | Personal |
| `/payroll`, `/payroll/history`, `/payroll/[payrollId]` | Nóminas |
| `/contracts`, `/quick-contract`, `/contract-builder` | Contratos |
| `/materials`, `/suppliers`, `/financial` | Operación |
| `/config`, `/config/users`, `.../invitations`, `.../permissions`, `.../billing`, `.../contracts`, `.../receipts` | Configuración |

## Layout

- `src/app/(app)/layout.tsx`: protege rutas (redirect `/login` si no hay usuario Supabase); `Sidebar`, `Topbar`, `OnboardingChecklist`, `PlanUpgradeModalHost`, `SubscriptionReadOnlyBanner`, `ReportProblemFab`.
- Títulos de página derivados de `pathname`.

## Hooks importantes

- **`useUser` / sesión Supabase** — usado en layout.
- **`usePermissions` / `useUserRole`** (`hooks/useUserRole.ts`): organizaciones, rol, flags por recurso (`permissions` desde API), alineado con `subscriptionGate`.
- **`getApiOptions(organizationId)`** — adjunta `X-Organization-Id`.

## Estado

- Principalmente **React state** local + **Supabase session**; cola offline en `offlineQueue` para mutaciones sin red (`apiClient.ts`).

## Comunicación con backend

- **`apiClient`:** base `NEXT_PUBLIC_API_URL` (default `http://localhost:3000` en código — verificar contra puerto API real en dev).
- Headers: `Authorization` + `X-Organization-Id`.
- Errores de plan: evento `PLAN_UPGRADE_NEEDED_EVENT` si `isPlanUpgradeApiError`.

## Asistencia y nómina (papel en UI)

- **Asistencia** (`/projects/.../attendance` o ruta equivalente bajo el proyecto): el usuario registra **presencia** por día (lun–sáb). Esa captura es la **fuente de hechos** de asistencia en la semana.
- **Nómina** (`/payroll`, etc.): muestra renglones y totales. Tras el backend, si existe nómina en **borrador** para la misma obra y semana, los días (y monto) de línea pueden **sincronizarse** con la asistencia guardada; el usuario deja de depender de rellenar a mano `days_worked` como única verdad.
- Sigue pudiéndose ajustar nómina por API de ítems (bonos, descuentos, etc.) según permisos; el tablero de nómina refleja el estado devuelto por el API tras recargar.

## Otros

- **Mapas:** Leaflet (`leaflet`, `react-leaflet`).
- **Editor:** TipTap para plantillas de contrato.
- **Charts:** Recharts en dashboards.
- **Píxel Meta (ruta de plantilla lead):** `app/plantilla-control-obra/layout.tsx` — solo monta el cargador de pixel si existe `NEXT_PUBLIC_META_PIXEL_ID` (ver `15-infrastructure.md`).
