# 17 — Roadmap técnico sugerido (priorizado por riesgo/valor)

Basado en hallazgos del código auditado. Orden sugerido para un equipo nuevo.

## P0 — Estabilidad y seguridad

1. **Auditar rutas** que mutan datos sin `requirePermission` cuando `RBAC_ENFORCE=true` en prod; cerrar IDOR en `findUnique`/`update` por id.
2. **PDF:** monitorizar memoria del proceso Chromium compartido bajo carga.
3. **Alinear variables de entorno** dev: `NEXT_PUBLIC_API_URL` ↔ puerto real del API.

## P1 — Escalabilidad operativa

4. **Sustituir cola en memoria** por cola persistente (Redis, SQS, BullMQ) para recibos de nómina si hay más de una instancia o se requiere durabilidad.
5. **Rate limiting** en `/demo-request` y posiblemente `/feedback`.

## P2 — Deuda de datos y claridad

6. **Migración/limpieza** de `UserPlan` y campos org deprecated si ya no se leen.
7. **Tests automatizados** de seguridad multi-tenant (ya hay `tests/security` en Jest — extender cobertura de permisos).

## P3 — Mejoras opcionales

8. **OpenAI:** auditar usos reales (`ai.service.ts`) y deshabilitar si no se usa en prod.
9. **Documentar** límites de Render/plan en runbook (fuera del repo).

## Qué se puede ignorar a corto plazo (si el tráfico es bajo)

- Optimización micro de métricas de payroll salvo que los logs muestren cuellos de botella reales.
- Reescritura de modelos snake_case Prisma si no bloquea features.
