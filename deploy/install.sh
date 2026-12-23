#!/usr/bin/env bash
# Instalación de Construcasa ERP en Ubuntu Server 24.04. Se puede repetir sin daño.
#   sudo bash deploy/install.sh
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

pide_root
tomar_candado
# shellcheck disable=SC1091
. /etc/os-release
[ "${ID:-}:${VERSION_ID:-}" = ubuntu:24.04 ] ||
  log "AVISO: esto está pensado para Ubuntu 24.04 (aquí: ${PRETTY_NAME:-desconocido})."

# Clave aleatoria segura para URLs (solo 0-9 a-f).
aleatorio() { openssl rand -hex 32; }

# --- 1) Programas -----------------------------------------------------------
log "Instalando programas…"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl openssl git jq restic rclone ufw unattended-upgrades >/dev/null

if ! docker compose version >/dev/null 2>&1; then
  log "Instalando Docker desde su repositorio oficial…"
  for p in docker.io docker-compose docker-compose-v2 podman-docker containerd runc; do
    apt-get remove -y -qq "$p" >/dev/null 2>&1 || true
  done
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin >/dev/null
fi
systemctl enable --now docker >/dev/null 2>&1

# --- 2) Configuración y secretos (solo se crea lo que falta) ----------------
[ -f "$ENV_FILE" ] || (umask 077; echo "# Construcasa ERP. SECRETO: no compartir. Ver .env.example" > "$ENV_FILE")
chmod 600 "$ENV_FILE"

por_defecto() { [ -n "$(env_get "$1")" ] || env_set "$1" "$2"; }
por_defecto PUBLIC_URL https://obras.construcasaarquitectos.com
por_defecto CF_ACCESS_TEAM_DOMAIN morning-sound-e5a3.cloudflareaccess.com
por_defecto CF_ACCESS_AUD 009f93ecfe6a74d0a1f8e69711561391e50dab75e1299d1f31285ee2cd518bdf
por_defecto RESTIC_REPOSITORY rclone:drive:construcasa-respaldos
por_defecto MODULE_PAYROLL false

if [ -z "$(env_get INITIAL_ADMIN_EMAIL)" ]; then
  [ -t 0 ] || morir "falta INITIAL_ADMIN_EMAIL: ejecuta install.sh desde una terminal."
  correo=""
  until [[ "$correo" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]]; do
    read -r -p "Correo del primer administrador (el mismo que autorizaste en Cloudflare Access): " correo
  done
  env_set INITIAL_ADMIN_EMAIL "${correo,,}"
fi

if [ -z "$(env_get POSTGRES_PASSWORD)" ]; then
  if docker volume inspect construcasa_pgdata >/dev/null 2>&1; then
    morir "ya existe la base de datos pero .env no tiene POSTGRES_PASSWORD. No se genera otra (dejaría la API sin acceso): recupera tu .env."
  fi
  env_set POSTGRES_PASSWORD "$(aleatorio)"
fi
por_defecto FILES_SIGNING_SECRET "$(aleatorio)"

if [ -z "$(env_get RESTIC_PASSWORD)" ]; then
  [ -z "$(estado_get ultimo_exito)" ] ||
    morir ".env no tiene RESTIC_PASSWORD pero ya hubo respaldos. Vuelve a ponerla (la que guardaste fuera de la máquina)."
  clave=""
  if [ -t 0 ]; then
    echo
    echo "¿Estás recuperando una máquina y ya tienes respaldos? Pega su contraseña de respaldo."
    read -r -s -p "Si es una instalación nueva, solo presiona Enter: " clave
    echo
  fi
  if [ -n "$clave" ]; then
    env_set RESTIC_PASSWORD "$clave"
    env_set RECUPERANDO 1
  else
    env_set RESTIC_PASSWORD "$(aleatorio)"
  fi
  unset clave
fi

if [ -z "$(env_get CLOUDFLARE_TUNNEL_TOKEN)" ] && [ -t 0 ]; then
  echo
  read -r -s -p "Pega el token del túnel de Cloudflare (no se verá) y presiona Enter: " token
  echo
  token=${token##* } # por si pegaste el comando completo "cloudflared service install XXXX"
  if [[ "$token" =~ ^[A-Za-z0-9_=+/-]{40,}$ ]]; then
    env_set CLOUDFLARE_TUNNEL_TOKEN "$token"
  else
    log "AVISO: eso no parece un token; se omite. Vuelve a ejecutar install.sh cuando lo tengas."
  fi
  unset token
fi

# --- 3) Carpetas ------------------------------------------------------------
FILES=$(carpeta_archivos)
mkdir -p "$FILES" "$STATE_DIR" /var/cache/restic
chmod 755 "$STATE_DIR"
chmod 700 /var/cache/restic
find "$FILES" \( ! -uid "$APP_UID" -o ! -gid "$APP_UID" \) -exec chown -h "$APP_UID:$APP_UID" {} +
chmod 750 "$FILES"

# --- 4) Cortafuegos: nada entra, salvo SSH desde la red de casa --------------
log "Configurando el cortafuegos…"
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
# La máquina virtual de Claude (red por defecto de libvirt) no entra al servidor. Va antes de los "allow".
ufw deny from 192.168.122.0/24 >/dev/null
for red in ${SSH_DESDE:-10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 fe80::/10}; do
  ufw allow from "$red" to any port 22 proto tcp >/dev/null
done
ufw delete allow OpenSSH >/dev/null 2>&1 || true
ufw delete allow 22/tcp >/dev/null 2>&1 || true
ufw --force enable >/dev/null

# --- 5) Actualizaciones de seguridad automáticas ----------------------------
# Reinicio automático de madrugada solo si el disco no está cifrado o se abre solo (TPM).
reiniciar=true
for dev in $(blkid -t TYPE=crypto_LUKS -o device 2>/dev/null || true); do
  if ! command -v clevis >/dev/null || ! clevis luks list -d "$dev" 2>/dev/null | grep -q tpm2; then
    reiniciar=false
    log "AVISO: $dev está cifrado sin desbloqueo por TPM; no habrá reinicios automáticos."
  fi
done
cat > /etc/apt/apt.conf.d/20auto-upgrades <<CONF
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
CONF
cat > /etc/apt/apt.conf.d/52construcasa <<CONF
Unattended-Upgrade::Automatic-Reboot "$reiniciar";
Unattended-Upgrade::Automatic-Reboot-Time "04:30";
CONF

# --- 6) Tareas programadas --------------------------------------------------
log "Programando el respaldo diario…"
crontab -l 2>/dev/null | grep -v construcasa-backup | crontab - || true # respaldo semanal antiguo
cat > /etc/systemd/system/construcasa-respaldo.service <<UNIT
[Unit]
Description=Respaldo cifrado de Construcasa ERP
After=docker.service network-online.target
Wants=network-online.target
StartLimitIntervalSec=6h
StartLimitBurst=4

[Service]
Type=oneshot
Environment=HOME=/root ESPERA_CANDADO=1800
ExecStart=/bin/bash "$DEPLOY_DIR/respaldo.sh"
Restart=on-failure
RestartSec=30min
UNIT
cat > /etc/systemd/system/construcasa-respaldo.timer <<UNIT
[Unit]
Description=Respaldo diario de Construcasa ERP

[Timer]
OnCalendar=*-*-* 03:10:00
RandomizedDelaySec=10min
# Si la máquina estaba apagada a esa hora, se hace al encender.
Persistent=true

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload

# Al entrar por SSH se muestra el estado.
cat > /etc/update-motd.d/99-construcasa <<MOTD
#!/bin/sh
bash "$DEPLOY_DIR/estado.sh" 2>/dev/null || true
MOTD
chmod 755 /etc/update-motd.d/99-construcasa

# --- 7) Arrancar ------------------------------------------------------------
log "Construyendo y arrancando (la primera vez tarda varios minutos)…"
if [ -n "$(env_get CLOUDFLARE_TUNNEL_TOKEN)" ]; then
  dc up -d --build
else
  dc up -d --build db api web proxy
  log "AVISO: sin token del túnel, el sistema aún no se ve desde internet."
fi
espera_sano api 300 || morir "la API no arrancó. Revisa: cd $DEPLOY_DIR && sudo docker compose logs --tail=100 api"

# --- 8) Respaldos -----------------------------------------------------------
preparar_restic
pendiente=""
if [[ "$RESTIC_REPOSITORY" == rclone:* ]]; then
  remoto=${RESTIC_REPOSITORY#rclone:}
  rclone listremotes 2>/dev/null | grep -qx "${remoto%%:*}:" || pendiente="conectar Google Drive (sudo rclone config)"
fi

if [ "$(env_get RECUPERANDO)" = 1 ]; then
  log "Máquina en recuperación: NO se activa el respaldo diario hasta restaurar."
  log "Conecta Drive y ejecuta:  sudo bash $DEPLOY_DIR/restore.sh"
elif [ -n "$pendiente" ]; then
  systemctl enable --now construcasa-respaldo.timer >/dev/null 2>&1
  log "FALTA: $pendiente y volver a ejecutar install.sh. Sin eso NO hay respaldos."
else
  restic snapshots >/dev/null 2>&1 || restic init
  if [ -z "$(estado_get ultimo_exito)" ]; then
    bash "$DEPLOY_DIR/respaldo.sh" || log "AVISO: el primer respaldo falló. Revisa estado.sh."
  fi
  systemctl enable --now construcasa-respaldo.timer >/dev/null 2>&1
fi

# --- 9) La contraseña del respaldo ------------------------------------------
# Se escribe directo a la pantalla (/dev/tty) para que no quede en registros.
if [ ! -f "$STATE_DIR/clave-guardada" ] && [ "$(env_get RECUPERANDO)" != 1 ]; then
  if [ -t 0 ] && { true > /dev/tty; } 2>/dev/null; then
    {
      echo
      echo "================ GUARDA ESTO FUERA DE ESTA MÁQUINA ================"
      echo "Contraseña del respaldo (RESTIC_PASSWORD):"
      echo
      echo "    $(env_get RESTIC_PASSWORD)"
      echo
      echo "Sin ella los respaldos NO se pueden abrir, ni por ti ni por nadie."
      echo "Anótala en papel o en tu gestor de contraseñas."
      echo "==================================================================="
    } > /dev/tty
    read -r -p "Cuando ya la hayas guardado escribe GUARDADA: " resp
    if [ "$resp" = GUARDADA ]; then touch "$STATE_DIR/clave-guardada"; clear > /dev/tty || true; fi
  else
    log "AVISO: ejecuta install.sh desde una terminal para ver y guardar la contraseña del respaldo."
  fi
fi

log "Instalación terminada."
bash "$DEPLOY_DIR/estado.sh" || true
