# Supabase Backup & Recovery Runbook

Procedimiento P0 para proteger datos reales de clientes.

## Alcance real

Supabase hace backups diarios de la base de datos desde el Dashboard, pero esos backups **no incluyen archivos de Supabase Storage**. La base guarda metadata de archivos; los PDFs/objetos reales viven aparte.

Por eso este runbook separa:

- **Base de datos Postgres:** organizaciones, obras, pedidos, asistencia, nóminas, contratos, permisos, metadata de Storage.
- **Supabase Storage:** PDFs de recibos, contratos y cualquier archivo subido.

## Frecuencia mínima

- Mientras haya 1-3 clientes: backup manual semanal, idealmente viernes después del cierre de nómina.
- Antes de cualquier migración Prisma: backup manual de DB.
- Antes de cambios en contratos, nómina, recibos o Storage: backup DB + Storage.
- Si se incorpora un tercer cliente activo: subir esto a backup operativo fijo semanal con prueba de restore mensual.

## Verificar backups automáticos de Supabase

En Supabase Dashboard:

1. Ir a `Database > Backups`.
2. Confirmar si el proyecto está en Free, Pro, Team o Enterprise.
3. Confirmar retención visible.
4. Guardar evidencia: fecha/hora del último backup disponible.

Referencia actual Supabase:

- Free/Pro/Team/Enterprise tienen backups diarios.
- Pro conserva 7 días; Team 14; Enterprise hasta 30.
- Backups de DB no restauran objetos borrados de Storage.
- PITR requiere plan compatible y compute mínimo.

## Backup manual de base de datos

Requisitos locales:

- Tener instalado PostgreSQL client (`pg_dump` disponible en terminal).
- Tener `DIRECT_DATABASE_URL` de Supabase directo, puerto `5432`.
- Ejecutar desde `backend/`.

Comando:

```bash
cd backend
DIRECT_DATABASE_URL="postgresql://..." npm run backup:db
```

Salida:

```text
backups/supabase/<timestamp>/
  schema.sql
  data.sql
  manifest.json
```

Notas:

- Este backup exporta el schema `public`.
- No incluye `auth`, `storage` ni otros schemas administrados por Supabase.
- No reemplaza el backup físico del Dashboard para desastre completo.
- Sirve como respaldo lógico rápido para revisar/restaurar datos de negocio.

## Backup manual de Storage

Requisitos:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- Ejecutar desde `backend/`.

Comando:

```bash
cd backend
SUPABASE_URL="https://..." SUPABASE_SERVICE_ROLE_KEY="..." npm run backup:storage
```

Salida:

```text
backups/supabase-storage/<timestamp>/
  <bucket>/
    ...
  manifest.json
```

Regla de seguridad:

- Nunca subir `backups/` a Git.
- Nunca compartir carpetas de backup por WhatsApp.
- Guardar copia en disco externo o nube privada controlada por el dueño.

## Restore de emergencia

### Caso A: pérdida o corrupción fuerte de DB productiva

Usar primero Supabase Dashboard:

1. Avisar ventana de mantenimiento.
2. Ir a `Database > Backups`.
3. Elegir backup inmediatamente anterior al incidente.
4. Restaurar desde Dashboard.
5. Validar login, organizaciones, obras, pedidos, asistencia, nómina y contratos.
6. Revisar Storage manualmente si el incidente involucró archivos.

Este camino puede dejar el proyecto inaccesible durante la restauración.

### Caso B: se borró/rompió un registro puntual

No restaurar producción completa de inmediato.

1. Exportar backup manual si todavía es posible.
2. Crear proyecto temporal de Supabase o DB local.
3. Restaurar `schema.sql` y `data.sql` ahí.
4. Extraer manualmente los registros necesarios.
5. Reinsertar/corregir en producción con SQL revisado.

### Caso C: se borró un PDF/archivo de Storage

Los backups de DB no recuperan el objeto.

1. Buscar el archivo en `backups/supabase-storage/<timestamp>/`.
2. Subirlo al mismo bucket y path original.
3. Confirmar que el registro en DB apunta al path/URL correcto.
4. Probar descarga desde la app.

## Prueba mensual de restore

Una vez al mes:

1. Generar backup DB + Storage.
2. Confirmar que `schema.sql`, `data.sql` y `manifest.json` existen.
3. Confirmar que Storage descargó al menos los buckets esperados.
4. Abrir un PDF de contrato o recibo desde la carpeta local.
5. Documentar fecha, tamaño aproximado y resultado.

No probar restore directo sobre producción.

## Qué hacer antes de migraciones

1. Ejecutar `npm run backup:db`.
2. Confirmar que el backup terminó sin errores.
3. Ejecutar `npx prisma migrate status`.
4. Aplicar migración.
5. Probar login, pedidos, asistencia, nómina, recibos, contratos y permisos.

## Señales de alarma

- No existe backup visible en Dashboard.
- `pg_dump` falla por conexión directa.
- `backup:storage` no lista buckets.
- Storage manifest reporta 0 archivos cuando ya existen contratos/recibos.
- No se puede abrir un PDF descargado del backup.

Si aparece cualquiera de estas señales, no hacer migraciones ni deploys riesgosos hasta resolverlo.
