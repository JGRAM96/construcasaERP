# Frontend Runtime State

Documentación técnica basada en el análisis del código actual.

---

## 1. Arquitectura

### Framework

- **Next.js** (App Router)
- **React** (client components)
- **Supabase** (auth)
- **Tailwind CSS** (estilos)
- **Leaflet** (mapas)

### Estructura de carpetas

```
frontend/
├── app/
│   ├── (app)/           # Rutas protegidas (layout con auth)
│   │   ├── dashboard/   # admin, resident, compras
│   │   ├── config/      # users, permissions, invitations
│   │   ├── projects/    # list, [id], [id]/workers, orders, attendance, edit
│   │   ├── payroll/     # list, [payrollId]
│   │   ├── workers/     # [id] (perfil)
│   │   ├── suppliers/   # list (placeholder)
│   │   ├── contracts/
│   │   ├── contract-builder/
│   │   ├── quick-contract/
│   │   └── layout.tsx
│   ├── login/
│   ├── register/
│   ├── page.tsx         # Landing
│   └── layout.tsx      # Root layout
├── components/
├── hooks/
└── lib/
```

---

## 2. Rutas activas

| Ruta | Página | Protección |
|------|--------|------------|
| / | Landing | Pública |
| /login | Login | Pública |
| /register | Registro | Pública |
| /dashboard | Redirect por rol | useUser (auth) |
| /dashboard/admin | Dashboard admin | useUser |
| /dashboard/resident | Dashboard residente | useUser |
| /dashboard/compras | Dashboard compras | useUser |
| /projects | Lista obras | useUser |
| /projects/[id] | Detalle obra | useUser |
| /projects/[id]/edit | Editar obra | useUser |
| /projects/[id]/workers | Personal | useUser |
| /projects/[id]/orders | Pedidos | useUser |
| /projects/[id]/attendance | Asistencia | useUser |
| /payroll | Lista nóminas | useUser + canManagePayroll redirect |
| /payroll/[payrollId] | Detalle nómina | useUser |
| /workers/[id] | Perfil worker | useUser |
| /suppliers | Proveedores | useUser |
| /config | Config | useUser |
| /config/users | Usuarios org | useUser |
| /config/permissions | Permisos | useUser |
| /config/invitations | Invitaciones | useUser |
| /contracts | Mis contratos | useUser |
| /contract-builder | Contrato avanzado | useUser |
| /quick-contract | Contrato rápido | useUser |

**Protección por roles:** No hay guards por ruta. El layout verifica `useUser`; si no hay usuario, redirige a `/login`. La visibilidad de módulos se controla en el **Sidebar** según `role` (admin, residente, compras). Algunas páginas redirigen si no tienen permiso (ej. payroll → projects si !canManagePayroll).

---

## 3. Layout

### Layout principal (`app/(app)/layout.tsx`)

- **useUser:** Si no hay usuario → redirect `/login`
- **usePermissions:** Espera a que carguen permisos antes de renderizar
- **Sidebar** (izquierda, colapsable en móvil)
- **Topbar** (título, menú hamburguesa)
- **main** con `p-4 sm:p-6`
- **OfflineSyncIndicator**

### Responsive

- Sidebar: `fixed` en móvil, `md:relative` en desktop
- Backdrop en móvil cuando sidebar abierto
- `min-w-0 min-h-0` para evitar overflow en flex
- Topbar con botón menú para abrir sidebar

---

## 4. Hooks globales

### useUser

**Ubicación:** `hooks/useUser.ts`

**Fuente:** Supabase `getUser()` y `onAuthStateChange`

**Retorno:** `{ user, loading }`

**Uso:** Layout para proteger rutas; dashboard admin para datos de usuario.

### useUserRole

**Ubicación:** `hooks/useUserRole.ts`

**Fuente:** API `GET /organizations/me`

**Retorno:** `{ role, organizationId, organizations, loading, error, refetch }`

**Uso:** Sidebar (navegación), edit proyecto (organizationId), suppliers (organizationId), config users.

### usePermissions

**Ubicación:** `hooks/useUserRole.ts`

**Fuente:** `useUserRole` + API `GET /permissions/me`

**Retorno:** `{ role, loading, canCreateProjects, canManageWorkers, ... }`

**Uso:** Layout (espera loading), config, projects, project detail, workers, attendance, orders, payroll.

### useUserPlan

**Ubicación:** `hooks/useUserPlan.ts`

**Fuente:** API (probablemente `/user` o similar)

**Uso:** Dashboard admin (límites de plan).

---

## 5. Estado global

- **Sin Context:** No hay React Context para auth o permisos.
- **Sin Zustand/Redux:** No hay store global.
- **Estado local:** Cada componente/hook mantiene su estado. `useUser` y `usePermissions` se llaman en varios sitios; cada instancia hace sus propias peticiones.
- **Supabase session:** La sesión se mantiene en Supabase client (localStorage/cookies).

---

## 6. Problemas detectados

### Responsive (móvil)

1. **Layout bloqueante:** Si `permissionsLoading` es true, se muestra "Cargando aplicación…" en pantalla completa. En conexiones lentas puede ser molesto.
2. **Tablas:** Varias páginas usan tablas (`<table>`) sin scroll horizontal explícito. En móvil pueden desbordar.
3. **Sidebar:** En móvil se cierra al navegar (`onClick={onClose}`), correcto.

### Render innecesario

1. **usePermissions en layout:** El layout espera `permissionsLoading` antes de renderizar toda la app. Cualquier página que use permisos fuerza esta espera global.
2. **Múltiples llamadas:** `useUserRole` y `usePermissions` se usan en Sidebar, layout, y varias páginas. Cada mount puede disparar peticiones repetidas (GET /organizations/me, GET /permissions/me).

### Acoplamiento

1. **Sidebar desacoplado de permisos:** La navegación usa solo `role`, no los flags de `usePermissions`. Si se añaden permisos configurables, el Sidebar no los refleja.
2. **PAGE_TITLES incompleto:** `getPageTitle` en layout no incluye `/payroll`, `/suppliers`, `/workers/[id]`. Esos títulos pueden mostrarse genéricos.
3. **Suppliers sin backend:** La página `/suppliers` llama `GET /suppliers` que no existe. Mostrará error o lista vacía.
