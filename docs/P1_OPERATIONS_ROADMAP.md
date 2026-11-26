# P1 Operations Roadmap

Problemas P1 activos despues de cerrar P0 de deploy, observabilidad, backups y funnel.

## P1.1 Rate limiting en endpoints sensibles

Estado: implementado.

Cubierto:

- `/demo-request`: limite por IP y por email.
- `/feedback`: limite por usuario autenticado.
- Respuesta esperada al exceder: `429 RATE_LIMITED`.
- Se puede desactivar temporalmente con `RATE_LIMIT_DISABLED=true`, solo para debugging.

Motivo:

- Protege formularios publicos contra spam.
- Evita abuso de envio de emails desde lead magnet/demo.
- Baja ruido operativo en Render y Resend.

## P1.2 Trazabilidad de acciones criticas

Estado: implementado parcialmente con logs estructurados.

Objetivo:

- Saber que usuario genero, edito, cerro o reemplazo informacion critica.

Alcance inicial:

- Generacion de nomina: `PayrollController.generate`.
- Reemplazo de nomina: `PayrollController.replace`.
- Edicion de items de nomina: `PayrollController.updateItems`.
- Cierre de nomina: `PayrollController.close`.
- Generacion de recibos: `payroll.combinedPdf` y `payrollReceipt.individualPersistence`.
- Generacion/regeneracion de contratos: `ContractController.generate`, `ContractFromTemplate.generate`, `ContractController.regenerate`.
- Cambios de permisos/invitaciones: `OrgUsers.invite`, `OrgUsers.updateRole`, `OrgUsers.remove`, `invitations.accept`, `invitations.decline`, `invitations.resend`, `invitations.delete`, `Permissions.update`.

Implementacion sugerida:

- Primero logs estructurados con `userId`, `organizationId`, `resourceId`, `action`.
- Despues tabla durable de auditoria si el volumen/cliente lo exige.

Pendiente:

- Tabla durable `audit_events` si un cliente pide historial formal.

## P1.3 Cola durable para PDFs

Estado: cola en memoria endurecida; cola durable pendiente.

Implementado ahora:

- `PAYROLL_QUEUE_CONCURRENCY`: concurrencia de jobs PDF en memoria. Default `1`.
- `PAYROLL_QUEUE_MAX_PENDING`: maximo de jobs pendientes. Default `25`.
- `MAX_COMBINED_PDF_JOBS`: maximo de PDFs combinados retenidos en memoria para polling. Default `20`.
- Rechazo controlado con `503 PAYROLL_PDF_QUEUE_FULL` cuando la cola esta saturada.
- Logs estructurados para encolado, inicio, fin, saturacion y fallos de jobs: `inMemoryJobQueue`, `payrollReceipt.combinedPdfJob`, `payrollReceipt.individualPersistence`.
- Al descargar un PDF async listo, el buffer se elimina de memoria para no acumular PDFs grandes.

No implementar cola durable todavia salvo que:

- Haya mas de una instancia backend.
- Los jobs PDF no puedan perderse si Render reinicia.
- Aumenten batches de recibos/contratos.

Camino gradual:

1. Tabla `job_queue` en Postgres para recibos/contratos.
2. Worker separado cuando haya mas clientes.
3. Redis/BullMQ solo si hay volumen sostenido o multiples instancias.

## P1.4 Validacion unificada

Estado: iniciada.

Objetivo:

- Reducir errores silenciosos en rutas `orders`, `payroll`, `contracts`.

Orden recomendado:

1. `demo-request` y `feedback` ya tienen validacion simple.
2. `payroll/items` por riesgo alto. Implementado en `payrollItems.validation.ts`.
3. `contracts/generate-from-template`. Implementado en `contractFromTemplate.validation.ts`.
4. `orders` POST/PATCH. Implementado en `orders.validation.ts`.

No conviene meter Zod en todo de golpe; hacerlo por ruta critica.

Cubierto en `payroll/items`:

- `items` obligatorio, arreglo no vacio y maximo 250 elementos.
- `payrollItemId` o `workerId` requerido por item.
- `daysWorked` entero entre 0 y 7.
- `bonus`, `discount`, `infonavit`, `imss` numericos finitos y no negativos.
- `notes` solo `string` o `null`.
- `rfc`, `curp`, `nss` solo `string` si se envian.

Cubierto en `contracts/generate-from-template`:

- Payload debe ser objeto.
- `templateId`, `workerId` y `projectId` obligatorios.
- Los tres IDs deben ser `string`, no vacios y con longitud razonable.
- No se convierten objetos/arreglos a texto antes de validar.

Cubierto en `orders`:

- Crear pedido exige payload objeto, `items` no vacio y maximo 100 items.
- Cada item exige `materialName`, `unit` y `quantity` mayor que 0.
- Limites razonables para textos/notas.
- Cambio de estado exige `pending`, `approved`, `purchased` o `invoiced`.
- `purchased` exige `totalAmount` mayor que 0 y valida campos de factura/proveedor.

## P1.5 Incidentes operativos

Estado: implementado como runbook operativo inicial.

Objetivo:

- Que un fallo de cliente tenga respuesta repetible.

Implementado:

- `docs/INCIDENT_RESPONSE_RUNBOOK.md` con severidad P0/P1/P2.
- Datos minimos a capturar: hora, usuario, org, ruta, accion, error visible y logs.
- Decision clara: rollback, hotfix o soporte manual.
- Checklist P0 para fallos en login, pedidos, asistencia, nomina, recibos, contratos, roles o invitaciones.
- Plantilla interna para registrar causa, fix y validacion.

Pendiente:

- Convertir incidentes recurrentes en issues/tareas tecnicas si se repiten mas de una vez.
- Crear tabla durable de auditoria solo si un cliente exige historial formal.

## P1.6 Logs seguros en flujos criticos

Estado: implementado en los flujos mas sensibles.

Cubierto:

- `payroll.service.ts`: ya no imprime items/payloads completos ni datos legales; usa `payroll.updateItems` con conteos.
- `orders.controller.ts`: errores pasan por `logAppError` con `orderId`, `projectId`, `organizationId`, `userId`.
- `contracts.service.ts`: idempotencia bulk usa `contracts.bulk` con metadata minima.
- `dataGuardLog.ts`: usa `logAppWarn` estructurado.

Politica:

- No imprimir `req.body`, payloads completos, RFC/CURP/NSS, notas libres o mensajes de usuario.
- En logs productivos usar identificadores y conteos.
- Si se necesita detalle para depurar, pedir al cliente usar `Reportar problema` para capturar contexto tecnico.

## P1.7 Panel admin operativo

Estado: implementado MVP.

Cubierto:

- Nuevo endpoint `GET /admin/operations` protegido por `requirePlatformAdmin`.
- Vista de feedback tecnico reciente y conteo 24h.
- Vista de demo requests recientes y conteo 24h.
- Vista de metricas recientes de PDF de nomina (`payroll_processing_metrics`).
- Vista de estado actual de `payrollQueue`: pendientes, corriendo, concurrencia y maximo.
- El panel usa carga parcial: si un modulo admin falla, no tumba todo el panel.

Pendiente:

- Confirmar que tu usuario productivo tenga `User.isPlatformAdmin = true`.
- Mas adelante, crear tabla durable para eventos de auditoria si necesitas buscar logs historicos sin depender de Render.
