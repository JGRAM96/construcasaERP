# Incident Response Runbook

Guia operativa minima para fallos productivos en Tuvia. El objetivo no es burocracia: es evitar decisiones improvisadas cuando un cliente esta usando pedidos, asistencia, nomina, recibos, contratos, roles o invitaciones.

## Severidad

### P0 - Operacion bloqueada

Usar P0 si ocurre cualquiera de estos casos:

- No se puede iniciar sesion o seleccionar organizacion.
- Pedidos, asistencia, nomina, recibos o contratos no cargan para un cliente real.
- Se genera un PDF incorrecto o no se puede generar.
- Un usuario ve informacion de otra organizacion.
- Cambio de roles/permisos deja fuera a administradores reales.

Accion esperada: pausar pruebas con clientes, recopilar evidencia y decidir rollback u hotfix en menos de 30 minutos.

### P1 - Flujo degradado

Usar P1 si el sistema funciona, pero con errores parciales:

- Un PDF tarda demasiado pero termina.
- Un pedido o contrato falla solo con ciertos datos.
- El boton `Reportar problema` llega sin suficiente contexto.
- Render muestra errores aislados sin impacto confirmado.

Accion esperada: reproducir, corregir y desplegar en ventana controlada.

### P2 - Mejora operativa

Usar P2 para ruido, advertencias, deuda tecnica o mejoras sin impacto directo en cliente.

## Datos Minimos a Capturar

Antes de tocar codigo o datos, registrar:

- Fecha y hora local.
- Cliente/empresa afectada.
- `organizationId` si esta disponible.
- Usuario afectado y rol.
- Ruta o pantalla.
- Accion exacta: crear pedido, guardar asistencia, generar nomina, generar recibo, generar contrato, invitar usuario, cambiar permiso.
- Mensaje visible para el usuario.
- Captura de pantalla si existe.
- Log de Render relacionado.
- Log estructurado relacionado, por ejemplo `PayrollController.generate`, `payrollReceipt.combinedPdfJob`, `ContractFromTemplate.generate`, `OrdersController.create`, `feedback.received`.
- Si el usuario uso `Reportar problema`, buscar el registro con `feedback.received`.

## Decision: Rollback, Hotfix o Soporte Manual

### Hacer rollback si:

- El deploy nuevo rompio login, pedidos, asistencia, nomina, recibos, contratos, roles o invitaciones.
- El error afecta a mas de una organizacion.
- No se puede reproducir rapido pero el flujo productivo esta bloqueado.
- Render muestra fallos repetidos de arranque, memoria o Playwright.

### Hacer hotfix si:

- El problema esta claramente localizado.
- La correccion es pequena y verificable.
- Hay forma de probar el flujo afectado antes de pedir al cliente que reintente.

### Dar soporte manual temporal si:

- El cliente necesita operar hoy.
- La falla afecta solo salida auxiliar, por ejemplo descarga PDF, pero los datos base estan bien.
- Se puede generar o corregir el documento con respaldo de base de datos/logs sin tocar codigo.

## Checklist P0

1. Confirmar si el cliente esta bloqueado ahora.
2. Pedir al usuario que use `Reportar problema` desde la pantalla afectada si puede entrar.
3. Revisar Render logs en la ventana de tiempo del fallo.
4. Buscar logs por `organizationId`, `payrollId`, `contractId`, `orderId` o `jobId`.
5. Revisar si el deploy mas reciente coincide con la hora del fallo.
6. Si coincide y afecta flujo critico, hacer rollback desde Render.
7. Si no coincide, reproducir localmente o con cuenta de prueba.
8. Antes de migraciones o cambios de datos, ejecutar backup segun `SUPABASE_BACKUP_RECOVERY_RUNBOOK.md`.
9. Aplicar fix minimo.
10. Validar con `npm run build` en backend si toca backend.
11. Desplegar y probar solo el flujo afectado.
12. Registrar causa probable, fix aplicado y evidencia de validacion.

## Comunicacion al Cliente

Mensaje inicial:

> Ya estoy revisando el fallo. Por favor no repitas la accion varias veces para evitar duplicados. Si puedes, usa el boton "Reportar problema" desde esa pantalla para que me llegue el contexto tecnico.

Mensaje si hay rollback:

> Detecte que el ultimo cambio afecto ese flujo. Voy a regresar temporalmente a la version anterior y despues aplico la correccion con mas calma. Te aviso cuando puedas reintentar.

Mensaje si es hotfix:

> Ya encontre el origen probable y estoy subiendo una correccion pequena. En cuanto termine el deploy pruebo el flujo y te aviso para reintentar.

Mensaje de cierre:

> El flujo ya quedo validado. La causa fue: [causa corta]. La correccion aplicada fue: [fix corto]. Si vuelve a pasar, usa el boton de reporte desde la misma pantalla.

## Registro Interno

Usar este formato en notas internas:

```text
Fecha/hora:
Severidad:
Cliente/organizacion:
Usuario/rol:
Flujo:
Ruta:
Accion:
Error visible:
Logs relacionados:
Deploy relacionado:
Decision: rollback | hotfix | soporte manual
Causa probable:
Fix aplicado:
Validacion:
Pendiente:
```

## Reglas de Seguridad

- No corregir datos productivos sin backup cuando el cambio sea masivo o irreversible.
- No compartir capturas con datos de otros clientes.
- No publicar logs con tokens, cookies, payloads completos, RFC/CURP/NSS o mensajes privados.
- No hacer multiples deploys seguidos sin validar el flujo afectado entre cada uno.
