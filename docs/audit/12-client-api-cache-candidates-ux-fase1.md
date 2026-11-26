# Candidatos a caché en cliente (fase 1 · UX, sin implementación aún)

Objetivo: cuando se añada caché (p. ej. React Query, SWR o store global), priorizar recursos **repetidos** al navegar entre módulos y que ya concentran carga de lista/detalle.

## Prioridad sugerida (primero = mayor impacto)

1. **GET `/projects`** (y variantes con `organizationId`)  
   - Usada en nóminas, alta de trabajadores, flujos que montan el mismo desplegable o lista de obras.  
   - Candidata a clave: `[orgId, "projects", ...]`.

2. **GET `/payroll` y GET `/payroll/:id`**  
   - La página de nómina hace además múltiples `GET /payroll/:id` en paralelo (resúmenes / estados).  
   - Al volver a `/payroll` o reabrir detalle, reutilizar listas e items con TTL o `staleTime`.

3. **GET `/workers` y GET `/workers/:id`**  
   - Lista de personal y perfil: navegación lista ↔ ficha vuelve a pedir el mismo tronco.  
   - Caché por `orgId` + `workerId` para detalle; lista por `orgId`.

4. **GET `/contracts`**  
   - Lista de “mis contratos” al entrar a la sección: refetch al invalidar mutaciones, no al cada mount si los datos son recientes.

5. **GET `/permissions/me` y GET `/organizations/me`**  
   - Tras fase 1, una sola carga vía `AppAuthProvider` en el layout; si en el futuro se añade invalidación (cambio de rol), centralizar en un solo lugar y caché breve o invalidación explícita.

## Fuera de alcance de este documento

- Cambios de backend, ETags, o CDN.  
- Implementación concreta de la librería de datos.

## Referencia rápida de archivos

- Contratos: `frontend/src/app/(app)/contracts/page.tsx` — `GET /contracts`.  
- Nóminas: `frontend/src/app/(app)/payroll/page.tsx` — `GET /projects`, `GET /payroll`, `GET /payroll/:id`, etc.  
- Personal: `frontend/src/app/(app)/workers/page.tsx` y `.../workers/[id]/page.tsx` — `GET /workers`, `GET /workers/:id`, contratos y plantillas asociados.
