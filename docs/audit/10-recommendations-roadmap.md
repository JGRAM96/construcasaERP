# 10 — Recomendaciones y roadmap

Síntesis de auditorías **01–09**, priorizada para iterar rápido **sin** romper multi-tenant ni seguridad.

## P0 — Inmediato (antes o junto al próximo despliegue crítico)

1. **Forzar RBAC en producción:** `RBAC_ENFORCE=true`; verificar que `RBAC_LOG_ONLY` no esté activo en prod. Sin esto, la matriz de permisos es ilusoria.
2. **Endpoints de storage:** añadir comprobación de que el `path`/`object` pertenece a la organización del usuario (p. ej. prefijo `organizationId/` en paths de bucket o tabla de metadatos) **antes** de firmar; o restringir por rol explícito.
3. **Documentar en runbook** la variable `RBAC_ENFORCE` y el impacto — una sola línea en README interno evita incidentes repetidos.

## P1 — Corto plazo (1–2 sprints)

1. **Validación unificada:** introducir esquemas (p. ej. Zod) en rutas de alto riesgo (`orders`, `payroll`, `contracts` POST/PATCH).
2. **Refactor de `payroll.controller.ts`:** extraer handlers por archivo o por caso de uso; reducir duplicación con `memberCanCreateContracts` vs middleware.
3. **Unificar UX de pedidos:** decidir modal **o** ruta `/orders/new` como camino principal; deprecar el otro o compartir un solo layout.
4. **Componente modal base** (portal + scroll lock + capas) para reducir regresiones móviles.
5. **Cola durable** (Redis/BullMQ o cola gestionada) si hay más de una réplica del API o si los jobs de PDF no pueden perderse.

## P2 — Medio plazo

1. **Worker PDF separado** o pool de navegadores si la memoria/RSS en Render es problema.
2. **Auditoría de serializers:** no devolver `formData` JSON completo a roles con vista limitada si hay PII.
3. **Rate limiting** en API (por IP + por usuario) en `createApp.ts`.
4. **Tests de contrato** para endpoints críticos (IDOR: pedido de otra org debe 404/403).

## Decisiones de arquitectura sugeridas

| Decisión | Motivo |
|----------|--------|
| RBAC **siempre on** en prod | El código actual permite bypass silencioso |
| Paths de storage **con prefijo org** o ACL en BD | Evita IDOR en firmas |
| Cola externa antes de horizontalizar | `InMemoryJobQueue` no es segura multi-instancia |
| Un solo patrón de modal/layout móvil | Menos superficie de bugs UX |

## Qué retrasar (hasta tener P0/P1 bajo control)

- Nuevos roles/recursos RBAC sin migración de seeds y tests.
- Exponer más campos agregados financieros en API sin revisión por rol.
- Escalar réplicas del API sin cola compartida para jobs de nómina/PDF.

## Cierre

El sistema **puede** evolucionar rápido si:

1. La seguridad deja de depender de variables fáciles de olvidar.
2. Los flujos duplicados (pedidos, permisos) se reducen.
3. La infraestructura de jobs y PDF se alinea con el número de instancias previstas.
