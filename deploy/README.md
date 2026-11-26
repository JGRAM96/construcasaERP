# Construcasa ERP — instalación y operación

Copia interna de Tuvia para Construcasa Arquitectos. Sin Stripe, planes, landing ni registro público. La nómina está apagada.

## Cómo está armado

- **PC virtual** (Linux, 2 vCPU / 4 GB): corre `web` (Next.js), `api` (Express + PDF), `proxy` (Caddy) y `tunnel` (Cloudflare).
- **Supabase** (proyecto nuevo, separado del Tuvia comercial): base de datos, login y archivos.
- **Cloudflare**: el túnel publica `PUBLIC_URL` sin abrir puertos, y Access deja entrar solo a los correos autorizados.
- **Respaldo**: `pg_dump` semanal en `/opt/construcasa-backups` (se conservan 8).

## Instalación (una sola vez)

1. **Supabase**: crea un proyecto nuevo.
   - Storage → crea el bucket `contracts` (público, igual que en Tuvia).
   - Authentication → URL Configuration → Site URL = `PUBLIC_URL`; agrega `PUBLIC_URL/auth/callback` en Redirect URLs.
2. **PC virtual**: Ubuntu 24.04. Entra por SSH como root y ejecuta:
   ```bash
   git clone https://github.com/JGRAM96/construcasaERP.git /opt/construcasa
   cd /opt/construcasa
   cp deploy/.env.example deploy/.env
   nano deploy/.env        # llena los valores
   bash deploy/install.sh
   ```
3. **Primer usuario**: entra a `PUBLIC_URL/register?next=/onboarding/step-1`, crea tu cuenta y completa el nombre de la empresa. Después invita a los demás desde Configuración → Usuarios.

## Operación

- Estado: `cd /opt/construcasa/deploy && docker compose ps`
- Registros de la API: `docker compose logs --tail=200 api`
- Actualizar a la última versión: `bash /opt/construcasa/deploy/update.sh`
- Respaldo manual: `bash /opt/construcasa/deploy/backup.sh`

## Restaurar un respaldo

En un proyecto de Supabase vacío:
```bash
docker run --rm -i postgres:17-alpine pg_restore --no-owner --no-privileges \
  -d "postgresql://...DIRECT_URL..." < /opt/construcasa-backups/construcasa_FECHA.dump
```

## Reactivar nómina

En `deploy/.env` pon `MODULE_PAYROLL=true`. En `docker-compose.yml` agrega `NEXT_PUBLIC_MODULE_PAYROLL: "true"` en los `args` de `web`, y ejecuta `docker compose up -d --build`.
