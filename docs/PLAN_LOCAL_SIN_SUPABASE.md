# Plan: ERP 100 % local, sin Supabase

Rama: `local-sin-supabase`. `main` no se toca hasta que Gustavo lo revise.

## Meta
Todo corre en una mini PC con Docker: PostgreSQL + API + Web + Caddy + cloudflared.
Sin Supabase, sin contraseñas propias, sin puertos abiertos. ~5 usuarios.

## Hallazgo que obliga al paquete 1
18 de las 63 migraciones fallan en una base vacía (tablas creadas a mano en Supabase).
Hoy el sistema no puede instalarse desde cero.

## Decisiones cerradas (contrato entre paquetes)

### Identidad: Cloudflare Access
- La API verifica el JWT de la cabecera `Cf-Access-Jwt-Assertion` (respaldo: cookie `CF_Authorization`)
  con `jose`: firma RS256 contra `https://$CF_ACCESS_TEAM_DOMAIN/cdn-cgi/access/certs`, `iss`, `aud` = `CF_ACCESS_AUD`, `exp`.
  La cabecera `Cf-Access-Authenticated-User-Email` NO se usa: es falsificable.
- Correo en minúsculas -> fila en `users`. `req.user = { id, email }`, igual que hoy.
- Entra solo quien: ya es miembro de una organización, o tiene invitación vigente (se acepta sola,
  con el rol de la invitación), o es `INITIAL_ADMIN_EMAIL`. Los demás: 403 `{ code: "USER_NOT_ALLOWED" }`.
  Sin identidad válida: 401. Token sin correo (service token): 401.
- `GET /auth/me` -> 200 `{ user: { id, email, name } }` | 401 | 403.
- `AUTH_MODE=access` (default) | `dev` (usa `DEV_USER_EMAIL`; el proceso se niega a arrancar si NODE_ENV=production).
- Anti-CSRF: la identidad ahora viaja sola en el navegador, así que POST/PUT/PATCH/DELETE exigen
  `Origin` permitido (PUBLIC_URL/CORS_ORIGINS) o, si falta Origin, `Sec-Fetch-Site: same-origin`. Si no, 403.
- Salir: `/cdn-cgi/access/logout`.

### Archivos: disco local
- `STORAGE_DIR` (en Docker `/data/files`), subcarpeta por bucket (`contracts`), mismas rutas de hoy.
- En la base se guarda `/files/<bucket>/<ruta>` (cada segmento con encodeURIComponent).
- `POST /storage/signed-url { url }` -> `{ signedUrl, expiresIn }`, misma respuesta que hoy.
  `signedUrl` = `/backend/files/<bucket>/<ruta>?exp=<unix>&sig=<hmac>` (prefijo configurable `FILES_PUBLIC_PREFIX`, default `/backend`).
  HMAC-SHA256 con `FILES_SIGNING_SECRET` (mín. 32 caracteres; sin él no arranca).
- `GET /files/:bucket/*` exige firma vigente Y usuario autenticado que sea miembro de la organización dueña de la ruta.
  Nunca sirve HTML/SVG en línea; `nosniff`; `Cache-Control: private, no-store`. Sin path traversal ni enlaces simbólicos.

### Base de datos
- Una sola migración inicial `0_init` equivalente a `schema.prisma` + SQL manual necesario. Las antiguas pasan a `prisma/migrations_legacy/`.

### Sin conexión
- Se apaga la cola de escrituras sin conexión: ante error de red se muestra el error y no se guarda nada en silencio.
  Se purga lo que haya quedado en el almacenamiento del navegador.

### Variables del servidor
`PUBLIC_URL, POSTGRES_PASSWORD, CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD, INITIAL_ADMIN_EMAIL, FILES_SIGNING_SECRET, CLOUDFLARE_TUNNEL_TOKEN, RESTIC_PASSWORD, RESTIC_REPOSITORY`
Desaparecen `SUPABASE_*` y `NEXT_PUBLIC_SUPABASE_*`. `install.sh` genera los secretos aleatorios.

## Paquetes

1. **Base de datos** (Opus) — `backend/prisma/**`, `backend/src/bootstrap`, `backend/src/system`.
   Listo cuando: una base vacía queda completa, con catálogos, y una segunda pasada no cambia nada.
2. **Acceso y permisos** (Opus) — `backend/src/core/auth`, `core/http`, `modules/organization/invitations`, `createApp.ts`, `app.ts`, pruebas.
   Listo cuando: pruebas con llaves RSA reales cubren firma falsa, aud ajeno, vencido, sin invitación, CSRF.
3. **Archivos en disco** (Sonnet) — `backend/src/core/storage`, `modules/storage` y los módulos que suben/borran archivos.
   Listo cuando: no queda `supabase` en el backend y hay pruebas de traversal, firma y organización ajena.
4. **Pantallas** (Sonnet) — `frontend/**`.
   Listo cuando: no queda `supabase` en el front, sin cola offline, compila.
5. **Instalación y respaldo** (Sonnet) — `deploy/**`, Dockerfiles, `.github/workflows`.
   Respaldo diario cifrado con restic hacia Drive (rclone): base Y archivos. Script de restauración y de prueba de restauración. Aviso de disco al 70 %.
6. **Revisión independiente** (Opus, sin haber escrito nada) — seguridad y huecos entre paquetes.
7. **Integración** (coordinador) — prueba completa con PostgreSQL real; corrige; sube.

## Fuera de alcance
Firma digital, checador, reportes fotográficos, planos, nómina (sigue apagada).

## Límites
- `main`, el repo original `tuvia` y su nube no se tocan.
- Ningún secreto en el repo.
- Nada de datos reales hasta tener una restauración probada en la mini PC.

## Estado al 23-dic-2026
Paquetes 1 a 7 terminados. Se agregó una segunda ronda por la revisión independiente:
permisos por puesto encendidos (también para archivos), pagos y pedidos sin duplicar,
borrado de empresa seguro, respaldo que detecta archivos faltantes, redirecciones a la dirección pública.

### Sin probar (solo se puede en la mini PC)
- Token real de Cloudflare Access y túnel.
- iPhone y Android reales.
- rclone con Google Drive, disco cifrado con TPM, corte de luz.

### Decisiones de Gustavo
- ¿El residente puede ver importes de compras y facturas? Hoy sí.
- ¿Tope de pagos a subcontratos? Hoy se puede pagar más de lo contratado.
- Nómina: antes de encenderla, revisar qué ve el residente.
