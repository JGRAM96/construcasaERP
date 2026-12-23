# shellcheck shell=bash
# Funciones compartidas por los scripts de deploy/. No se ejecuta solo.
# Las rutas se pueden cambiar con variables de entorno (lo usan las pruebas y CI).

DEPLOY_DIR="${DEPLOY_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}"
ENV_FILE="${ENV_FILE:-$DEPLOY_DIR/.env}"
STATE_DIR="${STATE_DIR:-/var/lib/construcasa}"
ESTADO_FILE="$STATE_DIR/estado"
LOCK_FILE="${LOCK_FILE:-/run/lock/construcasa.lock}"
DB_USER="${DB_USER:-construcasa}"
DB_NAME="${DB_NAME:-construcasa}"
# shellcheck disable=SC2034 # lo usan los scripts que cargan este archivo
APP_UID=10001

log() { printf '%s %s\n' "$(date '+%F %T')" "$*"; }
morir() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
pide_root() { [ "$(id -u)" -eq 0 ] || morir "ejecuta con sudo:  sudo bash $0"; }

# Lee una variable de .env sin ejecutar el archivo.
env_get() {
  [ -f "$ENV_FILE" ] || return 0
  awk -v k="$1" 'index($0, k "=") == 1 { v = substr($0, length(k) + 2) } END { print v }' "$ENV_FILE" |
    sed -e 's/\r$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/"
}

# Escribe KEY=valor en .env (permisos 600). El valor no pasa por la línea de comandos.
env_set() {
  local tmp
  tmp=$(umask 077; mktemp "$ENV_FILE.XXXXXX")
  if [ -f "$ENV_FILE" ]; then
    VALOR="$2" awk -v k="$1" '
      index($0, k "=") == 1 { if (!hecho) print k "=" ENVIRON["VALOR"]; hecho = 1; next }
      { print }
      END { if (!hecho) print k "=" ENVIRON["VALOR"] }' "$ENV_FILE" > "$tmp"
  else
    printf '%s=%s\n' "$1" "$2" > "$tmp"
  fi
  chmod 600 "$tmp"
  mv "$tmp" "$ENV_FILE"
}

carpeta_archivos() {
  local d="${FILES_DIR:-}"
  [ -n "$d" ] || d=$(env_get FILES_DIR)
  printf '%s\n' "${d:-/srv/construcasa/files}"
}

dc() {
  docker compose --project-directory "$DEPLOY_DIR" --env-file "$ENV_FILE" \
    -f "$DEPLOY_DIR/docker-compose.yml" "$@"
}

# Comandos de PostgreSQL dentro del contenedor db.
db_exec() { dc exec -T db "$@"; }
db_sql() { db_exec psql -U "$DB_USER" -X -q -At -v ON_ERROR_STOP=1 "$@"; }

# "tabla|filas" por cada tabla. El SQL entra por stdin.
# shellcheck disable=SC2034
SQL_CONTEOS="SELECT format('SELECT %L, count(*) FROM %I.%I', table_name, table_schema, table_name)
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name
\\gexec"

# Archivos de la carpeta, sin contar la papelera, temporales ni restos de una restauración.
contar_archivos() {
  find "$1" -mindepth 1 \( -path "$1/.papelera" -o -path "$1/.restaurando-*" -o -path "$1/.anterior-*" \
    -o -path "$1/lost+found" -o -name '.tmp-*' \) -prune -o -type f -print | wc -l | tr -d ' '
}

# Todas las rutas "/files/..." guardadas en cualquier columna de texto de la base.
# Se arma sola desde el catálogo de PostgreSQL: no hay una lista de tablas que mantener.
read -r -d '' SQL_REFS <<'SQL' || true
SELECT CASE WHEN c.data_type = 'ARRAY'
  THEN format('SELECT replace(v, chr(10), %L) FROM (SELECT unnest(%I)::text AS v FROM %I.%I) s WHERE v LIKE %L',
              ' ', c.column_name, c.table_schema, c.table_name, '/files/%')
  ELSE format('SELECT replace(%I::text, chr(10), %L) FROM %I.%I WHERE %I LIKE %L',
              c.column_name, ' ', c.table_schema, c.table_name, c.column_name, '/files/%')
  END
FROM information_schema.columns c
JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
  AND (c.data_type IN ('text', 'character varying', 'character')
       OR (c.data_type = 'ARRAY' AND c.udt_name IN ('_text', '_varchar', '_bpchar')))
\gexec
SQL

# listar_refs comando_psql...  (el comando recibe el SQL por stdin)
listar_refs() { "$@" <<<"$SQL_REFS" | LC_ALL=C sort -u; }

# refs_faltantes carpeta < rutas   -> imprime las rutas cuyo archivo no está en la carpeta.
refs_faltantes() {
  local url rel
  while IFS= read -r url; do
    rel=${url#/files/}
    printf -v rel '%b' "${rel//%/\\x}" # la base guarda cada segmento codificado (%20, %C3%B1…)
    [ -f "$1/$rel" ] || printf '%s\n' "$url"
  done
}

# comparar_conteos manifiesto conteos_restaurados
# Cada tabla debe tener las filas que había al respaldar (entre el conteo previo y el posterior al volcado).
comparar_conteos() {
  awk -F'|' '
    NR == FNR { if ($1 == "tabla") { a[$2] = $3 + 0; d[$2] = $4 + 0 }; next }
    { t = $1; n = $2 + 0; visto[t] = 1
      if (!(t in a)) { print "  tabla inesperada: " t; mal++; next }
      lo = a[t] < d[t] ? a[t] : d[t]; hi = a[t] > d[t] ? a[t] : d[t]
      if (n < lo || n > hi) { print "  " t ": " n " filas, se esperaban " lo (hi > lo ? "-" hi : ""); mal++ }
      total++; filas += n }
    END {
      for (t in a) if (!(t in visto)) { print "  falta la tabla " t; mal++ }
      print "Tablas comparadas: " total + 0 ", filas: " filas + 0 ", diferencias: " mal + 0
      exit (mal > 0 || total == 0) }
  ' "$1" "$2"
}

espera_sano() { # espera_sano servicio segundos
  local id estado fin=$((SECONDS + $2))
  while [ "$SECONDS" -lt "$fin" ]; do
    id=$(dc ps -q "$1" 2>/dev/null || true)
    if [ -n "$id" ]; then
      estado=$(docker inspect -f '{{.State.Health.Status}}' "$id" 2>/dev/null || true)
      [ "$estado" = healthy ] && return 0
    fi
    sleep 3
  done
  return 1
}

# Candado: solo un respaldo / restauración / actualización a la vez.
# Los scripts llamados desde otro que ya lo tiene no lo vuelven a pedir.
tomar_candado() {
  [ "${CONSTRUCASA_CON_CANDADO:-}" = 1 ] && return 0
  exec 9>"$LOCK_FILE"
  flock -w "${ESPERA_CANDADO:-0}" 9 ||
    morir "hay otro respaldo, restauración o actualización en marcha. Intenta en unos minutos."
  export CONSTRUCASA_CON_CANDADO=1
}

estado_get() {
  [ -f "$ESTADO_FILE" ] || return 0
  awk -v k="$1" 'index($0, k "=") == 1 { v = substr($0, length(k) + 2) } END { print v }' "$ESTADO_FILE"
}

estado_set() {
  local tmp
  mkdir -p "$STATE_DIR"
  tmp=$(mktemp "$STATE_DIR/.estado.XXXXXX")
  if [ -f "$ESTADO_FILE" ]; then
    awk -v k="$1" 'index($0, k "=") != 1' "$ESTADO_FILE" > "$tmp"
  fi
  printf '%s=%s\n' "$1" "$2" >> "$tmp"
  chmod 644 "$tmp"
  mv "$tmp" "$ESTADO_FILE"
}

preparar_restic() {
  command -v restic >/dev/null || morir "falta restic (ejecuta install.sh)"
  RESTIC_REPOSITORY="${RESTIC_REPOSITORY:-$(env_get RESTIC_REPOSITORY)}"
  RESTIC_PASSWORD="${RESTIC_PASSWORD:-$(env_get RESTIC_PASSWORD)}"
  [ -n "$RESTIC_REPOSITORY" ] || morir "falta RESTIC_REPOSITORY en .env"
  [ -n "$RESTIC_PASSWORD" ] || morir "falta RESTIC_PASSWORD en .env"
  export RESTIC_REPOSITORY RESTIC_PASSWORD
  export RCLONE_CONFIG="${RCLONE_CONFIG:-/root/.config/rclone/rclone.conf}"
  export RESTIC_CACHE_DIR="${RESTIC_CACHE_DIR:-/var/cache/restic}"
}

# Restaura una copia a una carpeta temporal y deja DUMP, MANIFIESTO y ARCHIVOS apuntando a ella.
extraer_respaldo() { # extraer_respaldo id destino
  restic restore "$1" --target "$2" >/dev/null
  MANIFIESTO=$(find "$2" -type f -path '*/respaldo-construcasa/manifiesto.txt' -print -quit)
  [ -n "$MANIFIESTO" ] || morir "la copia $1 no contiene manifiesto.txt"
  DUMP="$(dirname "$MANIFIESTO")/base.dump"
  [ -s "$DUMP" ] || morir "la copia $1 no contiene el volcado de la base"
  ARCHIVOS="$2$(sed -n 's/^files_dir=//p' "$MANIFIESTO")"
  [ -d "$ARCHIVOS" ] || morir "la copia $1 no contiene la carpeta de archivos"
}

# ultima_copia etiqueta_excluida...   -> id de la copia más reciente sin ninguna de esas etiquetas.
# Etiquetas: antes-restaurar, vacia (sistema sin usuarios), incompleta (faltaban archivos).
ultima_copia() {
  restic snapshots --tag construcasa --json |
    jq -r '[.[] | select([.tags[] | IN($ARGS.positional[])] | any | not)] | sort_by(.time) | last | .short_id // empty' \
      --args "$@"
}
