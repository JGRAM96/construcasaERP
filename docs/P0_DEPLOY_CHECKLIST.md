# P0 Deploy Checklist

Checklist operativo para desplegar sin romper los flujos que hoy sostienen la operación del cliente.

## Antes de hacer deploy

- Confirmar que `RBAC_ENFORCE=true` y `RBAC_LOG_ONLY=false` en Render backend.
- Confirmar que `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `FRONTEND_URL`, `STRIPE_*` y `RESEND_*` siguen configuradas.
- Si el deploy incluye migraciones Prisma o cambios en nómina/contratos/Storage, ejecutar backup DB según `docs/SUPABASE_BACKUP_RECOVERY_RUNBOOK.md`.
- Si el deploy toca PDFs, recibos, contratos o Storage, ejecutar backup de Storage según `docs/SUPABASE_BACKUP_RECOVERY_RUNBOOK.md`.
- Confirmar que el build de backend termina con `node scripts/installPlaywrightChromium.mjs`.
- Confirmar que `npm start` del backend ejecuta `node scripts/startRender.mjs`.
- Revisar que no haya migraciones pendientes si el cambio toca Prisma.
- Si hubo migración, probarla primero contra un proyecto/base no productiva.

## Smoke test backend

- Abrir `GET /health` del backend productivo.
- Revisar logs de Render durante el arranque.
- Confirmar log `startup.playwright.check` con `exists: true`.
- Confirmar que no aparece error de Chromium/Playwright al iniciar.
- Confirmar que no aparece error de Supabase/Prisma al iniciar.

## Smoke test frontend

- Login con usuario real de prueba.
- Confirmar que la organización activa carga.
- Confirmar que el menú y permisos aparecen según rol.
- Confirmar que el botón flotante `Reportar problema` abre y envía reporte.
- Verificar en base de datos o panel admin que el feedback incluye `--- CONTEXTO TECNICO ---`.
- Abrir landing pública y confirmar que los botones de WhatsApp abren con mensajes prellenados distintos según intención.
- Enviar una solicitud real de demo o lead magnet y confirmar log `demoRequest.received`.
- Confirmar que `/demo-request` y `/feedback` devuelven `429 RATE_LIMITED` si se exceden demasiados intentos.

## Flujos críticos del cliente

### Pedidos

- Crear un pedido en una obra.
- Agregar al menos un material.
- Cambiar estado del pedido según flujo normal.
- Validar que aparece en la lista y detalle de pedidos.
- Probar que payload inválido de creación/estado de pedido devuelva `400 Validation error`.

### Asistencia

- Abrir asistencia de una obra.
- Guardar asistencia de una semana de prueba.
- Refrescar la página y confirmar que los días guardados persisten.

### Nómina

- Generar nómina para la semana de prueba.
- Confirmar log `PayrollController.generate`.
- Confirmar total y renglones esperados.
- Editar un concepto menor en un item si aplica.
- Confirmar log `PayrollController.updateItems`.
- Confirmar que el total se recalcula.
- Probar que un payload inválido de `payroll/items` devuelva `400 Validation error`.
- Si se prueba reemplazo/cierre, confirmar logs `PayrollController.replace` y `PayrollController.close`.
- No cerrar nómina real sin revisión manual.

### Recibos

- Generar recibo individual.
- Generar PDF combinado si hay varios trabajadores.
- Descargar PDF y abrirlo.
- Confirmar logs `pdf.browser.launch`, `payroll.combinedPdf` y `payrollReceipt.individualPersistence`.
- Si se fuerza un PDF async por lote grande, confirmar logs `payrollReceipt.combinedPdfJob` y que una cola saturada responda `503 PAYROLL_PDF_QUEUE_FULL`.
- Confirmar que Render no muestra errores de memoria ni timeout.

### Contratos

- Generar contrato desde plantilla.
- Probar que payload inválido de `contracts/generate-from-template` devuelva `400 Validation error`.
- Descargar PDF.
- Confirmar que el PDF quedó en Supabase Storage y se puede abrir.
- Confirmar log `ContractFromTemplate.generate` o `ContractController.generate` con `Contract PDF generated`.
- Si se regenera un contrato, confirmar log `ContractController.regenerate`.

### Roles e invitaciones

- Invitar un usuario de prueba si aplica.
- Confirmar log `OrgUsers.invite`.
- Confirmar que el usuario entra con el rol esperado.
- Confirmar log `invitations.accept`.
- Si se cambia rol o se elimina usuario, confirmar logs `OrgUsers.updateRole` y `OrgUsers.remove`.
- Si se reenvía o cancela invitación, confirmar logs `invitations.resend` y `invitations.delete`.
- Si se cambia la matriz de permisos, confirmar log `Permissions.update`.
- Confirmar que un rol no-admin no puede ver configuración sensible.

## Después del deploy

- Abrir `/admin` con usuario platform admin y confirmar la sección `Operación crítica`.
- Confirmar que `/admin` muestre feedback técnico, demo requests, métricas PDF y estado de cola.
- Revisar Render logs durante 10 minutos.
- Revisar métricas de memoria y CPU del backend.
- Confirmar que `PAYROLL_QUEUE_CONCURRENCY`, `PAYROLL_QUEUE_MAX_PENDING` y `MAX_COMBINED_PDF_JOBS` tienen valores conservadores si se configuraron.
- Confirmar que no aparecen logs con payloads completos de nómina/pedidos (`Processing item`, `CREATING payroll item`, `req.body`).
- Hacer una prueba real del botón `Reportar problema`.
- Si un cliente reporta fallo, pedir que use el botón flotante antes de cerrar sesión.
- En WhatsApp Business, cargar respuestas rápidas desde `docs/WHATSAPP_CONVERSION_PLAYBOOK.md`.

## Rollback operativo

- Usar `docs/INCIDENT_RESPONSE_RUNBOOK.md` para clasificar severidad y registrar evidencia.
- Si falla login, pedidos, asistencia, nómina o generación PDF: pausar pruebas de cliente.
- Revertir al deploy anterior desde Render si el fallo afecta operación real.
- Registrar hora, usuario, organización, ruta y acción que falló.
- No intentar múltiples fixes en caliente sin reproducir el problema.
