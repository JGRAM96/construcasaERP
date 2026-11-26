# Persistencia de caché React Query (análisis · fase 4 · sin implementar)

## Opciones técnicas

- **`@tanstack/react-query-persist-client` + `createSyncStoragePersister`**
  - Almacenamiento típico: `localStorage` (sobrevive cierre de pestaña) o `sessionStorage` (solo mientras dura la sesión del navegador en esa pestaña).
  - Sincroniza el **Query cache** (no sustituye la seguridad del backend: RLS, sesión Supabase, `X-Organization-Id`).

- **Riesgos de `localStorage`**
  - Datos de dominio en claro (aunque sean “solo listas”); XSS amplía el impacto. Mitigar con CSP, `HttpOnly` cookies de sesión, y no persistir PII crítica sin cifrado (no requerido en esta fase).
  - Tamaño limitado (~5 MB): persistir solo claves ligeras o aplicar `dehydrateOptions.shouldDehydrateQuery` con filtros.

- **`sessionStorage`**
  - Menor persistencia, útil para “navegación en la misma sesión de tab” sin dejar rastro días después.

## Qué **sí** encaja para persistir (prioridad sugerida)

1. **Listas de bajo riesgo y alto impacto UX** (coinciden con fase 2–3: mismas claves bajo `organizationId`):
   - `['api', 'projects', 'list', orgId]`
   - `['api', 'contracts', 'list', orgId]`
   - `['api', 'workers', 'list', orgId]`

2. **TTL / maxAge** (si se implementa el persister): alinear o ser más corto que `staleTime` global (5 min) para forzar revalidación razonable al reabrir la app; o aceptar datos “viejos” hasta el próximo `refetch` según conectividad.

3. **No** persistir (o revalidar al hidratar siempre)
   - **Perfil de trabajador** `['api', 'workers', 'profile', orgId, workerId]` (documentos, sensibilidad, cambios frecuentes).
   - Cualquier query que conlleve payload grande o PII densa.
   - Resultados de **payroll** y agregados financieros, salvo criterio explícito de producto.

## Qué **no** implementar aún (según alcance fase 4)

- Sin plugin persister, sin cifrado adicional, sin migración de claves. Cuando toque, envolver en `PersistQueryClientProvider` solo bajo el árbol `(app)` y **filtrar** con `shouldDehydrateQuery` a las claves anteriores.

## Referencia

- [TanStack Query: Persisting offline](https://tanstack.com/query/latest/docs/framework/react/plugins/persistQueryClient)
