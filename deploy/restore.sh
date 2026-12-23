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
[ -d "$FILES" ] || morir "no existe la carpeta de archivos $FILES"
FILES=$(realpath "$FILES")
TS=$(date +%Y%m%d_%H%M%S)
# Todo se mueve DENTRO de la carpeta de archivos: así funciona aunque sea un disco montado.
# Los nombres que empiezan con punto no los sirve la API ni entran al respaldo.
NUEVOS="$FILES/.restaurando-$TS"
ANTERIORES="$FILES/.anterior-$TS"
BD_NUEVA="${DB_NAME}_nueva"
BD_ANTERIOR="${DB_NAME}_anterior_$TS" # con fecha: un reintento nunca pisa la base original
mkdir -p "$STATE_DIR"
MARCA="$STATE_DIR/restauracion-en-curso"
TMP=$(mktemp -d "$STATE_DIR/restaurar.XXXXXX")

fase=preparar # preparar -> cambiar -> listo
bd_paso=0     # 1: la original ya se renombró; 2: la restaurada ya ocupa su lugar
ar_paso=0     # 1: sacando los archivos actuales; 2: metiendo los restaurados

mover_contenido() { # mover_contenido origen destino (no toca las carpetas de restauración)
  find "$1" -mindepth 1 -maxdepth 1 ! -name '.restaurando-*' ! -name '.anterior-*' ! -name lost+found \
    -exec mv -t "$2" -- {} +
}
existe_bd() { [ "$(db_sql -d postgres -c "SELECT count(*) FROM pg_database WHERE datname = '$1'")" = 1 ]; }
renombrar_bd() {
  db_sql -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$1'" >/dev/null &&
    db_sql -d postgres -c "ALTER DATABASE $1 RENAME TO $2"
}

revertir() {
  local ok=1
  log "Algo falló: regresando todo como estaba…" >&2
  dc stop api web || true
  if [ "$ar_paso" = 2 ]; then mover_contenido "$FILES" "$NUEVOS" || ok=0; fi
  if [ "$ar_paso" -ge 1 ] && [ "$ok" = 1 ]; then mover_contenido "$ANTERIORES" "$FILES" && rmdir "$ANTERIORES" || ok=0; fi
  if [ "$bd_paso" = 2 ]; then renombrar_bd "$DB_NAME" "$BD_NUEVA" || ok=0; fi
  if [ "$bd_paso" -ge 1 ] && existe_bd "$BD_ANTERIOR"; then renombrar_bd "$BD_ANTERIOR" "$DB_NAME" || ok=0; fi
  dc up -d api web proxy || ok=0
  if [ "$ok" = 1 ]; then
    rm -f "$MARCA"
    log "Se regresó al estado anterior." >&2
  else
    log "NO se pudo revertir del todo. No borres nada: la base original es '$DB_NAME' o '$BD_ANTERIOR' y los archivos originales están en $FILES o en $ANTERIORES. Pide ayuda." >&2
  fi
  return $((1 - ok))
}

al_salir() {
  local rc=$? limpiar=1
  trap '' INT TERM HUP
  set +e
  if [ "$fase" = cambiar ]; then revertir || limpiar=0; fi
  if [ "$fase" != listo ] && [ "$limpiar" = 1 ]; then
    rm -rf -- "${NUEVOS:?}" # solo es la copia descargada
    db_sql -d postgres -c "DROP DATABASE IF EXISTS $BD_NUEVA WITH (FORCE)" >/dev/null 2>&1
  fi
  rm -rf -- "${TMP:?}"
  [ "$rc" -eq 0 ] || log "LA RESTAURACIÓN NO SE COMPLETÓ (código $rc)" >&2
}
trap al_salir EXIT
trap 'exit 130' INT TERM HUP

# Se elige y descarga ANTES del respaldo previo, para que "el último" no sea el estado actual.
[ -n "$ID" ] || ID=$(ultima_copia antes-restaurar vacia incompleta)
[ -n "$ID" ] || morir "no hay ninguna copia completa y con datos. Revisa --lista y elige una: restore.sh ID"
log "Descargando la copia $ID…"
extraer_respaldo "$ID" "$TMP"

dc up -d db
espera_sano db 180 || morir "la base de datos no arrancó"
db_exec pg_restore --list < "$DUMP" > /dev/null

echo
echo "Vas a REEMPLAZAR los datos actuales por la copia $ID:"
echo "  fecha de la copia: $(sed -n 's/^fecha=//p' "$MANIFIESTO")"
echo "  archivos: $(sed -n 's/^archivos_despues=//p' "$MANIFIESTO")"
echo "  usuarios: $(awk -F'|' '$1 == "tabla" && $2 == "User" { print $4 }' "$MANIFIESTO")"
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

# --- Preparar y verificar todo, sin tocar todavía lo que está en uso ---------
log "Preparando los archivos…"
find "$FILES" -mindepth 1 -maxdepth 1 -name '.restaurando-*' -exec rm -rf -- {} + # restos de un intento cortado
necesario=$(du -sk "$ARCHIVOS" | cut -f1)
libre=$(df -Pk "$FILES" | awk 'NR == 2 { print $4 }')
[ "$necesario" -lt "$libre" ] || morir "no cabe: se necesitan $necesario KB y hay $libre KB libres"
mkdir "$NUEVOS"
find "$ARCHIVOS" -mindepth 1 -maxdepth 1 ! -name '.restaurando-*' ! -name '.anterior-*' ! -name lost+found \
  -exec cp -a -t "$NUEVOS" -- {} +
if [ "$(id -u)" -eq 0 ]; then chown -R "$APP_UID:$APP_UID" "$NUEVOS"; fi

log "Restaurando la base en una base aparte…"
db_sql -d postgres -c "DROP DATABASE IF EXISTS $BD_NUEVA WITH (FORCE)" # solo la temporal
db_sql -d postgres -c "CREATE DATABASE $BD_NUEVA"
db_exec pg_restore -U "$DB_USER" -d "$BD_NUEVA" --no-owner --no-privileges --exit-on-error < "$DUMP"
db_sql -d "$BD_NUEVA" <<<"$SQL_CONTEOS" > "$TMP/restaurado.txt"
comparar_conteos "$MANIFIESTO" "$TMP/restaurado.txt" || morir "la base restaurada no coincide con la copia"
listar_refs db_sql -d "$BD_NUEVA" > "$TMP/refs.txt"
refs_faltantes "$NUEVOS" < "$TMP/refs.txt" > "$TMP/faltantes.txt"
if [ -s "$TMP/faltantes.txt" ]; then
  echo "ATENCIÓN: a esta copia le faltan $(wc -l < "$TMP/faltantes.txt" | tr -d ' ') archivo(s) que la base menciona."
  head -10 "$TMP/faltantes.txt"
  read -r -p 'Para restaurarla de todos modos escribe FALTAN ARCHIVOS: ' resp
  [ "$resp" = "FALTAN ARCHIVOS" ] || morir "cancelado; no se cambió nada"
fi

# --- Cambio (reversible) -----------------------------------------------------
echo "$(date -Iseconds) base_anterior=$BD_ANTERIOR archivos_anteriores=$ANTERIORES" > "$MARCA"
fase=cambiar
dc stop api web

log "Cambiando la base de datos…"
if existe_bd "$DB_NAME"; then
  renombrar_bd "$DB_NAME" "$BD_ANTERIOR"
  bd_paso=1
fi
renombrar_bd "$BD_NUEVA" "$DB_NAME"
bd_paso=2

log "Cambiando los archivos…"
mkdir "$ANTERIORES"
ar_paso=1
mover_contenido "$FILES" "$ANTERIORES"
ar_paso=2
mover_contenido "$NUEVOS" "$FILES"

dc up -d api web proxy
espera_sano api 240 || morir "la API no arrancó con los datos restaurados"
fase=listo
rmdir "$NUEVOS" 2>/dev/null || rm -rf -- "${NUEVOS:?}"
rm -f "$MARCA"

estado_set ultimo_conteo "$(contar_archivos "$FILES")"
estado_set archivos_faltantes 0
if [ "$(env_get RECUPERANDO)" = 1 ]; then env_set RECUPERANDO 0; fi
# En una máquina recién instalada, el respaldo diario queda activado al terminar de restaurar.
if [ "$(id -u)" -eq 0 ] && [ -f /etc/systemd/system/construcasa-respaldo.timer ]; then
  systemctl enable --now construcasa-respaldo.timer
fi

log "Restauración completa."
echo "Quedaron guardados, por si acaso: la base '$BD_ANTERIOR' y la carpeta $ANTERIORES"
echo "Este script nunca los borra. Cuando confirmes que todo está bien, pide que se borren (ocupan disco)."
