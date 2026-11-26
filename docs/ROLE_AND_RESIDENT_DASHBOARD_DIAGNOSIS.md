# Diagnóstico: problemas de render por rol y clima en Resident Dashboard

**Fecha:** 7 de marzo de 2025  
**Alcance:** Payroll flicker en resident view, clima no visible en dashboard residente

---

## 1. Flujo de resolución de roles

### 1.1 `useUserRole` (`frontend/hooks/useUserRole.ts`)

| Aspecto | Detalle |
|---------|---------|
| **Carga inicial** | `loading: true`, `role: null` en el primer render |
| **Carga de rol** | `useEffect` llama a `GET /organizations/me` y obtiene `organizations[0].role` |
| **Normalización** | `normalizeRole()` mapea `owner` → `admin`, `residente` → `residente` |
| **Cuándo está disponible** | Tras completar la petición; `setLoading(false)` se ejecuta en `finally` |

### 1.2 `usePermissions` (`frontend/hooks/useUserRole.ts`)

| Aspecto | Detalle |
|---------|---------|
| **Override dev** | `getEffectiveRole(sessionRole)` usa `localStorage.devRole` si existe |
| **API de permisos** | Si `!loading && role` llama a `GET /permissions/me` |
| **Fallback** | Cuando `apiPerms.length === 0` usa permisos por rol (ej. `canManagePayroll: role === "admin"`) |
| **API de permisos** | Si `apiPerms.length > 0` usa `RolePermission` del backend para el rol del usuario |

### 1.3 Layout (`frontend/app/(app)/layout.tsx`)

- Solo usa `useUser` (auth), no `usePermissions` ni `useUserRole`.
- Mientras `user` esté cargando, muestra "Cargando…".
- No bloquea el render de hijos en función de permisos.

### 1.4 Sidebar (`frontend/components/ui/Sidebar.tsx`)

- Usa su propio `devRole` desde `localStorage`, no `usePermissions`.
- No filtra `NAV_ITEMS` por rol (se muestran todos).
- Solo ajusta el `href` de Dashboard según `devRole === "residente"`.
- No incluye Nómina en el menú lateral; esa entrada está solo en la página de proyecto.

### 1.5 Topbar (`frontend/components/ui/Topbar.tsx`)

- Solo muestra un badge "DEV ROLE" si hay `localStorage.devRole`.
- No participa en la lógica de permisos.

### 1.6 ¿Dónde se inyecta la navegación de Nómina?

**Archivo:** `frontend/app/(app)/projects/[id]/page.tsx`

```tsx
const ALL_NAV_CARDS = [
  { href: "orders", ... },
  { href: "workers", ... },
  { href: "attendance", ... },
  { href: "payroll", ... },   // ← Nómina
];

const navCards = ALL_NAV_CARDS.filter((c) => {
  if (c.href === "payroll") return canManagePayroll;  // ← Filtrado aquí
  ...
});
```

- `canManagePayroll` proviene de `usePermissions()`.
- La página **no usa** `loading` de `usePermissions()` para el filtrado.

---

## 2. Causa del parpadeo de Nómina (payroll flicker)

### 2.1 Diagnóstico

La página de proyecto (`projects/[id]/page.tsx`) no espera a que terminen de cargarse los permisos antes de renderizar las tarjetas de navegación.

Secuencia probable:

1. **Mount:** `useUserRole` empieza con `loading=true`, `role=null`.
2. **Primer render:** `getEffectiveRole(null)` devuelve `"residente"` si existe `localStorage.devRole`, o `null` si no.
3. **`permissionsToFlags`:**  
   - Si `apiPerms === []` → fallback:  
     - `canManagePayroll = role === "admin"`  
   - Si `role === null` o `role === "residente"` → `canManagePayroll === false`.
4. **Race con API de permisos:**  
   Cuando la API de permisos devuelve datos antes de que `role` esté actualizado, o si hay datos cacheados/incorrectos que conceden permisos de payroll, `canManagePayroll` puede ser `true` un momento y luego pasar a `false` al re-resolver permisos con el rol correcto.
5. **No hay gate de loading:**  
   Como no se usa `loading` de `usePermissions`, las tarjetas se muestran en cuanto `loading` del proyecto es `false`, aunque los permisos sigan cargando.

### 2.2 Causa raíz

- **Problema:** El proyecto no trata explícitamente `loading` de `usePermissions`.
- **Riesgo:** Breve ventana en la que:
  - `apiPerms` puede estar vacío o desactualizado,
  - `role` o `getEffectiveRole` pueden dar valores intermedios,
  - o la API de permisos devuelve datos que no corresponden al rol actual.
- **Efecto:** Durante un instante se muestra Nómina y luego se oculta al re-renderizar con el estado final.

### 2.3 Archivos implicados

| Archivo | Cambio necesario |
|---------|-------------------|
| `frontend/app/(app)/projects/[id]/page.tsx` | Usar `loading` de `usePermissions` y no mostrar/decidir tarjetas sensibles a rol hasta `!loading`. |
| `frontend/hooks/useUserRole.ts` | Opcional: definir comportamiento conservador cuando `loading === true` (ej. asumir sin permisos de admin). |

---

## 3. Inspección del clima en Resident Dashboard

### 3.1 Llamada API (`frontend/app/(app)/dashboard/resident/page.tsx`)

```tsx
useEffect(() => {
  if (!selectedProjectId) return;
  const s = await apiClient.get<ResidentSummary>(`/projects/${selectedProjectId}/resident-summary`);
  setSummary(s);
}, [selectedProjectId]);
```

- La ruta `/projects/:projectId/resident-summary` es correcta.

### 3.2 Contenido de la respuesta

El backend devuelve:

```ts
weather: {
  temperature: number;
  rainProbability: number;
  description: string;
} | null;
```

### 3.3 Condición de render del clima

```tsx
{summary.weather && (
  <CardContainer>...Clima...</CardContainer>
)}
```

- El bloque solo se muestra si `summary.weather` es truthy.

### 3.4 Conclusión en frontend

- La llamada es correcta.
- El clima se muestra solo si `weather !== null`.
- Si `weather` viene `null`, la tarjeta no se renderiza.

---

## 4. Inspección del flujo de clima en backend

### 4.1 `resident.service.ts`

```ts
let weather = null;
if (project.latitude != null && project.longitude != null) {
  weather = await getWeather(project.latitude, project.longitude);
}
```

- Solo llama a clima si el proyecto tiene `latitude` y `longitude` definidos.

### 4.2 `weather.service.ts`

- Usa `OPENWEATHER_API_KEY` en entorno.
- Si falta la clave: `console.warn` y retorna `null`.
- Llama a `https://api.openweathermap.org/data/2.5/weather?lat=...&lon=...`.

### 4.3 Posibles causas de `weather === null`

| Causa | Descripción |
|-------|-------------|
| Proyectos sin coordenadas | `latitude` y `longitude` suelen ser `NULL` en proyectos ya creados. La migración solo añade columnas. |
| `OPENWEATHER_API_KEY` | Si no está definida en `.env`, `getWeather` devuelve `null`. |
| Error de API | Errores de red o respuestas no válidas hacen que `getWeather` retorne `null`. |

---

## 5. Resumen ejecutivo

### 5.1 Parpadeo de Nómina

| Elemento | Detalle |
|----------|---------|
| **Causa raíz** | No se espera a que `usePermissions().loading` sea `false` antes de decidir si se muestra la tarjeta de Nómina. |
| **Archivo principal** | `frontend/app/(app)/projects/[id]/page.tsx` |
| **Estrategia** | Usar `loading` de `usePermissions` y no mostrar tarjetas sensibles a rol (o usar lógica conservadora) hasta `!loading`. |

### 5.2 Clima ausente

| Elemento | Detalle |
|----------|---------|
| **Causa raíz** | Proyectos sin `latitude`/`longitude` o falta de `OPENWEATHER_API_KEY`. |
| **Archivos** | `backend/src/core/weather/weather.service.ts`, `backend/src/modules/construction/resident/resident.service.ts` |
| **Estrategia** | 1) Añadir coordenadas a proyectos (UI de edición). 2) Configurar `OPENWEATHER_API_KEY` en `.env`. 3) Opcional: mostrar tarjeta de clima deshabilitada con mensaje informativo cuando no hay coords. |

---

## 6. Plan de corrección

### 6.1 Payroll flicker

1. En `frontend/app/(app)/projects/[id]/page.tsx`:
   - Añadir `loading: permissionsLoading` a la desestructuración de `usePermissions()`.
   - Usar `permissionsLoading` para:
     - No mostrar las tarjetas de acciones mientras `permissionsLoading === true`, o
     - Tratar explícitamente `permissionsLoading === true` como "sin permisos de admin" para payroll.
2. En `frontend/hooks/useUserRole.ts` (opcional):
   - Si `loading === true`, devolver flags conservadores (ej. `canManagePayroll: false`, etc.) para evitar mostrar contenido de admin durante la carga.

### 6.2 Clima no visible

1. **Backend:**  
   - Comprobar que `OPENWEATHER_API_KEY` esté en `.env`.  
   - Verificar que las migraciones aplicadas incluyan `latitude` y `longitude` en `projects`.

2. **Datos:**  
   - Añadir `latitude` y `longitude` al formulario de creación/edición de proyectos.  
   - O actualizar proyectos existentes con coordenadas manualmente o vía seed.

3. **Frontend (opcional):**  
   - Mostrar una tarjeta de clima "No disponible" con mensaje tipo "Configura las coordenadas del proyecto para ver el clima" cuando `summary.weather === null`.
