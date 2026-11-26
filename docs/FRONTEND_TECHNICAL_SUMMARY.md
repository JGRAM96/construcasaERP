# TUVIA Frontend — Resumen Técnico

**Documento de referencia del frontend TUVIA**  
**Última actualización:** Marzo 2026

---

## 1. Stack tecnológico

| Componente | Tecnología |
|------------|------------|
| **Framework** | Next.js 15 (App Router) |
| **React** | 19.x |
| **Lenguaje** | TypeScript 5.6 |
| **Estilos** | Tailwind CSS 3.4 |
| **Autenticación** | Supabase Auth (@supabase/supabase-js, @supabase/ssr) |
| **Iconos** | Lucide React |
| **Utilidades** | clsx, tailwind-merge, class-variance-authority |

---

## 2. Arquitectura general

```
┌─────────────────────────────────────────────────────────────────┐
│                        USUARIO (Browser)                         │
└─────────────────────────────────────────────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│  Next.js 15 (App Router)                                         │
│  - SSR / Client Components                                        │
│  - Ruta base: / (landing), /login, /register                     │
│  - Ruta app: /dashboard, /quick-contract, /contract-builder...   │
└─────────────────────────────────────────────────────────────────┘
              │                              │
              ▼                              ▼
┌──────────────────────────┐    ┌──────────────────────────────────┐
│  Supabase (Auth)         │    │  Backend Express (API)           │
│  - getSession()           │    │  NEXT_PUBLIC_API_URL              │
│  - onAuthStateChange()    │    │  apiFetch() + Bearer token       │
└──────────────────────────┘    └──────────────────────────────────┘
```

---

## 3. Estructura de carpetas

```
frontend/
├── app/
│   ├── layout.tsx              # Layout raíz (Inter, globals.css)
│   ├── page.tsx                 # Landing pública
│   ├── login/
│   │   └── page.tsx
│   ├── register/
│   │   └── page.tsx
│   └── (app)/                   # Grupo de rutas protegidas
│       ├── layout.tsx            # Layout con Sidebar + Topbar
│       ├── dashboard/
│       │   └── page.tsx
│       ├── quick-contract/
│       │   └── page.tsx
│       ├── contract-builder/
│       │   └── page.tsx
│       ├── contracts/
│       │   └── page.tsx
│       └── config/
│           └── page.tsx
├── components/
│   └── ui/
│       ├── Sidebar.tsx           # Navegación lateral
│       ├── Topbar.tsx            # Barra superior
│       ├── Logo.tsx              # Logo (navbar | sidebar)
│       ├── CardContainer.tsx
│       ├── SectionContainer.tsx
│       ├── StatCard.tsx
│       ├── ContractCard.tsx
│       ├── FormField.tsx
│       ├── WizardStep.tsx
│       ├── PrimaryButton.tsx
│       └── SecondaryButton.tsx
├── hooks/
│   ├── useUser.ts               # Estado de sesión Supabase
│   └── useUserPlan.ts           # Plan del usuario (API)
├── lib/
│   ├── api.ts                   # apiFetch() con auth
│   ├── supabaseClient.ts        # createClient()
│   └── utils.ts                 # cn() (clsx + twMerge)
├── public/
│   └── logo/
│       ├── tuvia-icon.png
│       └── tuvia-logo.png
├── globals.css
├── tailwind.config.ts
├── next.config.ts
└── package.json
```

---

## 4. Sistema de routing

### Rutas públicas (sin autenticación)

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/` | Landing | Página principal con beneficios, CTA, FAQ |
| `/login` | Login | Inicio de sesión con Supabase Auth |
| `/register` | Registro | Alta de usuarios |

### Rutas protegidas (requieren autenticación)

Todas bajo el grupo `(app)` con layout común:

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/dashboard` | Dashboard | Accesos rápidos a tipos de contrato, stats |
| `/quick-contract` | Contrato rápido | Wizard de 3 pasos (datos obra, cliente, económicos) |
| `/contract-builder` | Constructor avanzado | Tipo + cláusulas dinámicas + formulario |
| `/contracts` | Mis contratos | Listado e historial |
| `/config` | Configuración | Placeholder |

### Protección de rutas

- `app/(app)/layout.tsx` usa `useUser()`.
- Si no hay usuario: redirección a `/login`.
- Estados: `loading` → spinner, `!user` → redirección.

---

## 5. Layout y componentes de UI

### Layout principal (`app/(app)/layout.tsx`)

```
┌─────────────────────────────────────────────────────────────┐
│  Sidebar (w-64)  │  Topbar (h-14)                           │
│                  │  ──────────────────────────────────────  │
│  - Dashboard     │                                           │
│  - Contrato      │  main (flex-1 overflow-auto p-6)         │
│    rápido        │  {children}                               │
│  - Contrato      │                                           │
│    avanzado      │                                           │
│  - Mis           │                                           │
│    contratos     │                                           │
│  - Config        │                                           │
└─────────────────────────────────────────────────────────────┘
```

### Componentes clave

| Componente | Propósito |
|------------|-----------|
| **Sidebar** | Navegación con `NAV_ITEMS`, estado activo por pathname |
| **Topbar** | Título de página + botón notificaciones (placeholder) |
| **Logo** | Variantes `navbar` y `sidebar`, fallback a texto "T" |
| **FormField** | Label, required, error, wrapper para inputs |
| **ContractCard** | Tarjeta de contrato con tipo, fecha, descarga |
| **StatCard** | Métricas (icono, título, valor) |
| **PrimaryButton** | Botón principal (bg-tuvia-primary) |
| **SecondaryButton** | Botón secundario (border, bg-white) |
| **WizardStep** | Paso de wizard con indicador de progreso |

---

## 6. Autenticación

### Supabase Client

```typescript
// lib/supabaseClient.ts
createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY)
```

- Usa `@supabase/ssr` para cliente en navegador.
- Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

### Flujo

1. **Login:** `supabase.auth.signInWithPassword()`
2. **Registro:** `supabase.auth.signUp()`
3. **Sesión:** `supabase.auth.getSession()` / `getUser()`
4. **Listen:** `supabase.auth.onAuthStateChange()` para actualizar UI
5. **API:** `apiFetch()` añade `Authorization: Bearer ${session.access_token}`

### Hook useUser

- Estado: `user`, `loading`
- `getUser()` al montar
- `onAuthStateChange` para actualizaciones
- Devuelve `{ user, loading }`

---

## 7. Cliente API

### apiFetch (`lib/api.ts`)

```typescript
apiFetch(path: string, options?: RequestInit): Promise<Response>
```

- Base URL: `NEXT_PUBLIC_API_URL` o `http://localhost:3000`
- Headers automáticos:
  - `Authorization: Bearer <token>` (desde sesión Supabase)
  - `Content-Type: application/json`
- No lanza errores; el caller debe revisar `res.ok` y `res.status`.

### Uso típico

```typescript
const res = await apiFetch("/contracts");
if (!res.ok) { /* manejar error */ }
const { contracts } = await res.json();
```

---

## 8. Hooks

### useUser

- Fuente: `lib/supabaseClient` + `supabase.auth`
- Retorna: `{ user: User | null, loading: boolean }`
- Uso: protección de rutas, mostrar email, etc.

### useUserPlan

- Fuente: `GET /user/plan`
- Retorna: `{ plan: PlanData | null, loading: boolean }`
- PlanData: `{ plan, contractsUsed, contractsLimit }`
- Uso: mostrar plan actual (las restricciones visuales se eliminaron del dashboard)

---

## 9. Diseño y sistema de estilos

### Paleta TUVIA

| Token | Hex | Uso |
|-------|-----|-----|
| `tuvia-primary` | #1E3A8A | Azul principal, botones, links activos |
| `tuvia-secondary` | #10B981 | Verde, CTAs secundarios, descarga |
| `tuvia-dark` | #1F2937 | Texto principal |
| `tuvia-light` | #F3F4F6 | Fondo de página |

### Tailwind

- Config extendida con colores TUVIA.
- `globals.css` define CSS variables `:root` con la misma paleta.
- Utilidad `cn()` para combinar clases (clsx + tailwind-merge).

### Patrones de diseño

- Fondos: `bg-tuvia-light` en páginas, `bg-white` en cards.
- Bordes: `border-slate-200/80`, `border-slate-100`.
- Sombras: `shadow-sm`, `hover:shadow-md`.
- Transiciones: `transition-colors`, `transition-shadow`.
- Inputs: `rounded-lg`, `border-slate-300`, `focus:ring-tuvia-primary`.

### Tipografía

- Fuente: Inter (Google Fonts) vía `next/font`.
- Variable CSS: `--font-inter`.

---

## 10. Páginas principales

### Landing (`app/page.tsx`)

- Hero con valor proposición.
- Tarjetas de tipos de contrato (construcción, laborales).
- Sección industria (arquitectos, constructoras, ingenieros, desarrolladores).
- Beneficios (protección, rapidez, claridad).
- FAQ y CTA.
- Componentes: `CardContainer`, `SectionContainer`, `Logo`.
- Iconos: Lucide (Shield, Clock, Award, etc.).

### Dashboard (`app/(app)/dashboard/page.tsx`)

- Indicador: "Conectado como {email} — PLAN: {plan}".
- Tarjetas de acceso: Contrato rápido, Laborales, Obra, Avanzado.
- Stats: contratos generados, contratos este mes.
- Lista de contratos recientes con `ContractCard`.
- Descarga de PDF vía `handleDownload` (POST /contracts/generate).

### Contrato rápido (`app/(app)/quick-contract/page.tsx`)

- Wizard de 3 pasos: datos obra, cliente, económicos.
- Formulario dinámico desde `GET /quick-contract/form`.
- Vista previa: `POST /quick-contract/preview`.
- Generar: `POST /quick-contract/generate` → descarga PDF.
- Componentes: `WizardStep`, `FormField`.

### Constructor avanzado (`app/(app)/contract-builder/page.tsx`)

- Selector de tipo: obra (precio alzado, administración, etc.) o laboral.
- Tipo de cliente: persona física / moral.
- Cláusulas dinámicas desde `GET /legal/options`.
- Checkboxes por cláusula (OBL/REC/COND/OPC).
- Formulario según variables detectadas.
- Vista previa y generación PDF.

### Mis contratos (`app/(app)/contracts/page.tsx`)

- Listado de contratos del usuario (`GET /contracts`).
- Tarjetas con `ContractCard`, descarga y vista previa.

---

## 11. Variables de entorno

| Variable | Descripción | Ejemplo |
|----------|-------------|---------|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase | `https://xxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave anónima pública | `eyJ...` |
| `NEXT_PUBLIC_API_URL` | URL del backend Express | `https://tuvia-api.onrender.com` |

---

## 12. Scripts y despliegue

```json
{
  "dev": "rimraf .next && next dev",
  "build": "next build",
  "start": "next start",
  "lint": "next lint"
}
```

- **dev:** limpia `.next` y arranca dev.
- **build:** compilación de producción.
- **start:** sirve la build.
- Despliegue: GitHub → Render (Web Service).

---

## 13. Limitaciones actuales

- No hay integración con módulos CRM (proyectos, workers, attendance, payroll).
- Sidebar solo incluye flujo de contratos.
- No hay header `X-Organization-Id` para multiempresa.
- Botón de notificaciones en Topbar sin implementar.
- Página `/config` es placeholder.

---

## 14. Dependencias principales

```
next@15, react@19, react-dom@19
@supabase/supabase-js@2.99, @supabase/ssr@0.9
tailwindcss@3.4, lucide-react@0.577
clsx, tailwind-merge, class-variance-authority
```

---

*Documento generado para referencia técnica del frontend TUVIA.*
