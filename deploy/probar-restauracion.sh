#!/usr/bin/env bash
# Prueba que el último respaldo de verdad sirve. NO toca los datos en uso:
# restaura en un PostgreSQL temporal, compara conteos y archivos, y lo borra.
#   sudo bash deploy/probar-restauracion.sh
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

tomar_candado
preparar_restic
mkdir -p "$STATE_DIR"
TMP=$(mktemp -d "$STATE_DIR/prueba.XXXXXX")
CONT="construcasa-prueba-$$"
PRUEBA_DB="${PRUEBA_DB:-prueba}"
al_salir() {
  local rc=$?
  docker rm -fv "$CONT" >/dev/null 2>&1 || true
  rm -rf "$TMP"
  [ "$rc" -eq 0 ] || log "LA PRUEBA DE RESTAURACIÓN FALLÓ (código $rc)" >&2
}
trap al_salir EXIT

ID=$(ultima_copia)
[ -n "$ID" ] || morir "no hay ningún respaldo en $RESTIC_REPOSITORY"
log "Descargando la copia $ID…"
extraer_respaldo "$ID" "$TMP"
log "Fecha de la copia: $(sed -n 's/^fecha=//p' "$MANIFIESTO")"

log "Levantando un PostgreSQL temporal (sin red)…"
docker run -d --name "$CONT" --network none \
  -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB="$PRUEBA_DB" postgres:17-alpine >/dev/null
listo=0
for _ in $(seq 60); do
  if docker exec "$CONT" pg_isready -h 127.0.0.1 -U postgres -d "$PRUEBA_DB" >/dev/null 2>&1; then
    listo=1
    break
  fi
  sleep 2
done
[ "$listo" = 1 ] || morir "el PostgreSQL temporal no arrancó"

docker exec -i "$CONT" pg_restore -U postgres -d "$PRUEBA_DB" --no-owner --no-privileges --exit-on-error < "$DUMP"
docker exec -i "$CONT" psql -U postgres -d "$PRUEBA_DB" -X -q -At -v ON_ERROR_STOP=1 \
  <<<"$SQL_CONTEOS" > "$TMP/restaurado.txt"

# Cada tabla debe tener las filas que había al respaldar (entre el conteo previo y el posterior al volcado).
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
' "$MANIFIESTO" "$TMP/restaurado.txt" || morir "la base restaurada no coincide"

n=$(contar_archivos "$ARCHIVOS")
antes=$(sed -n 's/^archivos_antes=//p' "$MANIFIESTO")
despues=$(sed -n 's/^archivos_despues=//p' "$MANIFIESTO")
lo=$((antes < despues ? antes : despues))
hi=$((antes > despues ? antes : despues))
echo "Archivos recuperados: $n (al respaldar: $antes → $despues)"
if [ "$n" -lt "$lo" ] || [ "$n" -gt "$hi" ]; then morir "el número de archivos no coincide"; fi

estado_set ultima_prueba "$(date +%s)"
log "PRUEBA CORRECTA: el respaldo $ID se puede restaurar."
