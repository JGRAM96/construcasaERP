#!/usr/bin/env bash
# Respaldo cifrado: base de datos + carpeta de archivos (contratos, INE) → restic (Drive).
# Lo ejecuta el temporizador diario; a mano:  sudo bash deploy/respaldo.sh
# Sale con error si la base menciona archivos que no están en el disco (la copia se guarda
# igual, marcada como "incompleta", pero no cuenta como éxito ni borra copias viejas).
# Variables: ANTES_DE_RESTAURAR=1 (etiqueta la copia; no borra copias viejas ni cuenta como éxito).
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
ANTES="${ANTES_DE_RESTAURAR:-0}"

al_salir() {
  local rc=$?
  rm -rf "$STAGING"
  if [ "$rc" -ne 0 ]; then
    [ "$ANTES" = 1 ] || estado_set ultimo_resultado FALLO
    log "EL RESPALDO FALLÓ (código $rc)" >&2
  fi
}
trap al_salir EXIT

[ "$ANTES" = 1 ] || estado_set ultimo_intento "$(date +%s)"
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

log "Comprobando que existan los archivos que menciona la base…"
listar_refs db_sql -d "$DB_NAME" > "$STAGING/refs.txt"
refs_faltantes "$FILES" < "$STAGING/refs.txt" > "$STAGING/faltantes.txt"
if [ -s "$STAGING/faltantes.txt" ]; then
  # Segunda lectura: un archivo reemplazado mientras tanto no es un faltante.
  listar_refs db_sql -d "$DB_NAME" > "$STAGING/refs.txt"
  LC_ALL=C comm -12 "$STAGING/faltantes.txt" "$STAGING/refs.txt" > "$STAGING/siguen.txt"
  mv "$STAGING/siguen.txt" "$STAGING/faltantes.txt"
fi
faltan=$(wc -l < "$STAGING/faltantes.txt" | tr -d ' ')
usuarios_cero=0
if grep -qx 'User|0' "$STAGING/despues.txt"; then usuarios_cero=1; fi
archivos=$(contar_archivos "$FILES")

{
  echo "fecha=$(date -Iseconds)"
  echo "files_dir=$FILES"
  echo "archivos_antes=$archivos_antes"
  echo "archivos_despues=$archivos"
  echo "faltantes=$faltan"
  awk -F'|' 'NR == FNR { antes[$1] = $2; next }
       { print "tabla|" $1 "|" ($1 in antes ? antes[$1] : 0) "|" $2 }' \
    "$STAGING/antes.txt" "$STAGING/despues.txt"
} > "$STAGING/manifiesto.txt"
if [ "$faltan" -gt 0 ]; then
  log "FALTAN $faltan archivo(s) que la base menciona. Los primeros:" >&2
  head -10 "$STAGING/faltantes.txt" >&2
fi
rm "$STAGING/antes.txt" "$STAGING/despues.txt" "$STAGING/refs.txt"

etiquetas=(--tag construcasa)
if [ "$ANTES" = 1 ]; then etiquetas+=(--tag antes-restaurar); fi
if [ "$usuarios_cero" = 1 ]; then etiquetas+=(--tag vacia); fi
if [ "$faltan" -gt 0 ]; then etiquetas+=(--tag incompleta); fi

log "Subiendo copia cifrada a $RESTIC_REPOSITORY…"
restic unlock >/dev/null # quita solo candados huérfanos (p. ej. apagón a media copia)
restic backup --host construcasa "${etiquetas[@]}" \
  --exclude "$FILES/.restaurando-*" --exclude "$FILES/.anterior-*" "$STAGING" "$FILES"

if [ "$ANTES" = 1 ]; then
  log "Copia del estado actual guardada."
  exit 0
fi

if [ "$faltan" -gt 0 ]; then
  estado_set archivos_faltantes "$faltan"
  morir "respaldo INCOMPLETO: faltan $faltan archivo(s) en $FILES. ¿Está conectado el disco? No se borraron copias anteriores."
fi
estado_set archivos_faltantes 0

# Aviso si de pronto hay muchos menos archivos que en la copia anterior.
previo=$(estado_get ultimo_conteo)
caida=0
if [ "${previo:-0}" -ge 5 ] && [ $((archivos * 100)) -lt $((previo * 80)) ]; then
  caida=1
  estado_set alerta_archivos "$(date +%s) $previo $archivos"
  log "AVISO: había $previo archivos y ahora hay $archivos. No se borran copias anteriores." >&2
fi

if [ "$caida" = 0 ]; then
  log "Aplicando retención (7 diarios, 5 semanales, 12 mensuales)…"
  restic forget --host construcasa --tag construcasa --group-by host,tags \
    --keep-daily 7 --keep-weekly 5 --keep-monthly 12 --prune
fi

# Verificación semanal: estructura completa y hasta 2 GB de datos releídos desde Drive.
ultima=$(estado_get ultima_verificacion)
if [ $(($(date +%s) - ${ultima:-0})) -ge $((6 * 86400)) ]; then
  log "Verificando el repositorio…"
  restic check --read-data-subset=2G
  estado_set ultima_verificacion "$(date +%s)"
fi

estado_set ultimo_conteo "$archivos"
estado_set ultimo_exito "$(date +%s)"
estado_set ultimo_resultado OK
log "Respaldo correcto."
