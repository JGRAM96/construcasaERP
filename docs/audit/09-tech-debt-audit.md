# 09 — Deuda técnica

**Basado en hallazgos directos del código** (no inventario exhaustivo de cada archivo).

## Crítica

| Ítem | Evidencia |
|------|-----------|
| RBAC opcional por env | `requirePermission.ts`: sin `RBAC_ENFORCE=true` no hay enforcement |
| URLs firmadas sin autorización de objeto | `storage.routes.ts` + `storageSignedUrl.service.ts` |
| Seguridad efectiva = configuración | Riesgo de despliegue mal configurado |

## Alta

| Ítem | Evidencia |
|------|-----------|
| Cola de nómina solo en memoria | `inMemoryJobQueue.ts` — sin persistencia ni multi-instancia |
| Controlador de nómina monolítico | `payroll.controller.ts` tamaño y responsabilidades |
| Duplicación de flujos de pedido (modal vs página) | `orders/page.tsx` + `orders/new/page.tsx` + `OrderForm` variantes |
| Validación de entrada ad hoc | Controladores con validación manual en lugar de esquemas |

## Media

| Ítem | Evidencia |
|------|-----------|
| Prisma scope solo en subset de modelos | `prismaOrganizationMiddleware.ts` — riesgo si nuevo modelo olvidado |
| Permisos contrato/nómina duplicados | `memberCanCreateContracts` en `payroll.controller.ts` |
| Singleton Playwright compartido | `pdfBrowser.ts` — acoplamiento de fallos y recursos |
| Logs de debug en cola | `inMemoryJobQueue.ts` con `console.log` si `PAYROLL_QUEUE_DEBUG` |
| Mensajes API bilingües inconsistentes | p. ej. `orders.controller.ts` |

## Baja

| Ítem | Evidencia |
|------|-----------|
| `UserPlan` deprecado en schema | Comentario `@deprecated` en `schema.prisma` — limpieza pendiente |
| Documentación dispersa | Varios `docs/audit/*.md` previos; riesgo de contradicción si no se sincroniza |

## Notas

- **Deuda “positiva”:** uso de `p-limit` para PDF y errores de ledger explícitos (409) muestran **conciencia** de límites; falta completar con infraestructura (cola durable, RBAC obligatorio).
