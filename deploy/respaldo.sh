#!/usr/bin/env bash
# Respaldo cifrado: base de datos + carpeta de archivos (contratos, INE) → restic (Drive).
# Lo ejecuta el temporizador diario; a mano:  sudo bash deploy/respaldo.sh
# Variables: ANTES_DE_RESTAURAR=1 (etiqueta la copia y no borra copias viejas).
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

tomar_candado
preparar_restic
command -v jq >/dev/null || morir "falta jq"
FILES=$(carpeta_archivos)
[ -d "$FILES" ] || morir "no existe la carpeta de archivos $FILES"
FILES=$(realpath "$FILES")
mkdir -p "$STATE_DIR"
chmod 755 "$STATE_DIR"
STATE_DIR=$(realpath "$STATE_DIR")
ESTADO_FILE="$STATE_DIR/estado"
STAGING="$STATE_DIR/respaldo-construcasa"

al_salir() {
  local rc=$?
  rm -rf "$STAGING"
  if [ "$rc" -ne 0 ]; then
    estado_set ultimo_resultado FALLO
    log "EL RESPALDO FALLÓ (código $rc)" >&2
  fi
}
trap al_salir EXIT

estado_set ultimo_intento "$(date +%s)"
rm -rf "$STAGING"
(umask 077; mkdir -p "$STAGING")

# Tras un arranque, la base puede tardar en estar lista.
for _ in $(seq 60); do
  db_exec pg_isready -h 127.0.0.1 -U "$DB_USER" -d "$DB_NAME" </dev/null >/dev/null 2>&1 && break
  sleep 5
done

log "Volcando la base de datos…"
db_sql -d "$DB_NAME" <<<"$SQL_CONTEOS" > "$STAGING/antes.txt"
[ -s "$STAGING/antes.txt" ] || morir "la base no tiene tablas: no se respalda una base vacía"
archivos_antes=$(contar_archivos "$FILES")
db_exec pg_dump -U "$DB_USER" -d "$DB_NAME" --format=custom --compress=0 > "$STAGING/base.dump"
db_sql -d "$DB_NAME" <<<"$SQL_CONTEOS" > "$STAGING/despues.txt"

# Comprobar que el volcado se puede leer completo.
db_exec pg_restore --list < "$STAGING/base.dump" > /dev/null
db_exec pg_restore --file=/dev/null < "$STAGING/base.dump"

{
  echo "fecha=$(date -Iseconds)"
  echo "files_dir=$FILES"
  echo "archivos_antes=$archivos_antes"
  echo "archivos_despues=$(contar_archivos "$FILES")"
  awk -F'|' 'NR == FNR { antes[$1] = $2; next }
       { print "tabla|" $1 "|" ($1 in antes ? antes[$1] : 0) "|" $2 }' \
    "$STAGING/antes.txt" "$STAGING/despues.txt"
} > "$STAGING/manifiesto.txt"
rm "$STAGING/antes.txt" "$STAGING/despues.txt"

etiquetas=(--tag construcasa)
[ "${ANTES_DE_RESTAURAR:-}" = 1 ] && etiquetas+=(--tag antes-restaurar)

log "Subiendo copia cifrada a $RESTIC_REPOSITORY…"
restic unlock >/dev/null # quita solo candados huérfanos (p. ej. apagón a media copia)
restic backup --host construcasa "${etiquetas[@]}" "$STAGING" "$FILES"

if [ "${ANTES_DE_RESTAURAR:-}" != 1 ]; then
  log "Aplicando retención (7 diarios, 5 semanales, 12 mensuales)…"
  restic forget --host construcasa --tag construcasa --group-by host,tags \
    --keep-daily 7 --keep-weekly 5 --keep-monthly 12 --prune

  # Verificación semanal: estructura completa y hasta 2 GB de datos releídos desde Drive.
  ultima=$(estado_get ultima_verificacion)
  if [ $(($(date +%s) - ${ultima:-0})) -ge $((6 * 86400)) ]; then
    log "Verificando el repositorio…"
    restic check --read-data-subset=2G
    estado_set ultima_verificacion "$(date +%s)"
  fi
fi

estado_set ultimo_exito "$(date +%s)"
estado_set ultimo_resultado OK
log "Respaldo correcto."
