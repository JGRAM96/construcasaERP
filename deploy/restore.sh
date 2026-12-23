#!/usr/bin/env bash
# Restaura un respaldo SOBRE EL SISTEMA EN USO (base de datos y archivos).
#   sudo bash deploy/restore.sh              # el respaldo más reciente
#   sudo bash deploy/restore.sh ID           # uno concreto (ver: --lista)
#   sudo bash deploy/restore.sh --lista
# Antes de tocar nada respalda el estado actual. Si el sistema está tan roto que
# ese respaldo falla:  --sin-respaldo-previo  (pide una segunda confirmación).
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

SIN_PREVIO=0
LISTA=0
ID=""
for a in "$@"; do
  case "$a" in
    --lista) LISTA=1 ;;
    --sin-respaldo-previo) SIN_PREVIO=1 ;;
    -*) morir "opción desconocida: $a" ;;
    *) ID="$a" ;;
  esac
done

preparar_restic
if [ "$LISTA" = 1 ]; then
  exec restic snapshots --tag construcasa
fi

tomar_candado
FILES=$(carpeta_archivos)
TS=$(date +%Y%m%d-%H%M%S)
mkdir -p "$STATE_DIR"
TMP=$(mktemp -d "$STATE_DIR/restaurar.XXXXXX")
detenidos=0
al_salir() {
  local rc=$?
  rm -rf "$TMP"
  if [ "$detenidos" = 1 ]; then dc up -d api web proxy || true; fi
  [ "$rc" -eq 0 ] || log "LA RESTAURACIÓN NO SE COMPLETÓ (código $rc)" >&2
}
trap al_salir EXIT

# Se elige y descarga ANTES del respaldo previo, para que "el último" no sea el estado actual.
[ -n "$ID" ] || ID=$(ultima_copia)
[ -n "$ID" ] || morir "no hay ningún respaldo en $RESTIC_REPOSITORY"
log "Descargando la copia $ID…"
extraer_respaldo "$ID" "$TMP"

dc up -d db
espera_sano db 180 || morir "la base de datos no arrancó"
db_exec pg_restore --list < "$DUMP" > /dev/null

echo
echo "Vas a REEMPLAZAR los datos actuales por la copia $ID:"
echo "  fecha de la copia: $(sed -n 's/^fecha=//p' "$MANIFIESTO")"
echo "  archivos: $(sed -n 's/^archivos_despues=//p' "$MANIFIESTO")"
echo "  usuarios: $(awk -F'|' '$1 == "tabla" && $2 == "users" { print $4 }' "$MANIFIESTO")"
echo "Lo capturado después de esa fecha dejará de verse."
read -r -p 'Escribe RESTAURAR para continuar: ' resp
[ "$resp" = RESTAURAR ] || morir "cancelado; no se cambió nada"

if [ "$SIN_PREVIO" = 1 ]; then
  read -r -p 'No habrá respaldo del estado actual. Escribe SIN RESPALDO: ' resp
  [ "$resp" = "SIN RESPALDO" ] || morir "cancelado; no se cambió nada"
else
  log "Respaldando el estado actual antes de restaurar…"
  ANTES_DE_RESTAURAR=1 bash "$DEPLOY_DIR/respaldo.sh" ||
    morir "no se pudo respaldar el estado actual; no se cambió nada"
fi

detenidos=1
dc stop api web

# Se restaura en una base nueva; la actual solo se renombra si todo salió bien.
log "Restaurando la base de datos…"
db_sql -d postgres -c "DROP DATABASE IF EXISTS ${DB_NAME}_nueva WITH (FORCE)"
db_sql -d postgres -c "CREATE DATABASE ${DB_NAME}_nueva"
db_exec pg_restore -U "$DB_USER" -d "${DB_NAME}_nueva" --no-owner --no-privileges --exit-on-error < "$DUMP"

log "Preparando los archivos…"
mkdir -p "$(dirname "$FILES")"
cp -a "$ARCHIVOS" "$FILES.nuevo-$TS"
if [ "$(id -u)" -eq 0 ]; then chown -R "$APP_UID:$APP_UID" "$FILES.nuevo-$TS"; fi
chmod 750 "$FILES.nuevo-$TS"

db_sql -d postgres -c "DROP DATABASE IF EXISTS ${DB_NAME}_anterior WITH (FORCE)"
if [ "$(db_sql -d postgres -c "SELECT count(*) FROM pg_database WHERE datname = '$DB_NAME'")" = 1 ]; then
  db_sql -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB_NAME'" >/dev/null
  db_sql -d postgres -c "ALTER DATABASE $DB_NAME RENAME TO ${DB_NAME}_anterior"
fi
db_sql -d postgres -c "ALTER DATABASE ${DB_NAME}_nueva RENAME TO $DB_NAME"
if [ -d "$FILES" ]; then mv "$FILES" "$FILES.anterior-$TS"; fi
mv "$FILES.nuevo-$TS" "$FILES"

dc up -d api web proxy
detenidos=0
espera_sano api 240 || morir "se restauró, pero la API no arranca. Revisa: docker compose logs api"

# En una máquina recién instalada, el respaldo diario queda activado al terminar de restaurar.
if [ "$(id -u)" -eq 0 ] && [ -f /etc/systemd/system/construcasa-respaldo.timer ]; then
  systemctl enable --now construcasa-respaldo.timer
fi

log "Restauración completa."
echo "Quedaron guardados, por si acaso: la base '${DB_NAME}_anterior' y la carpeta $FILES.anterior-$TS"
echo "Cuando confirmes que todo está bien puedes borrar esa carpeta (ocupa disco)."
