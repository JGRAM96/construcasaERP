#!/usr/bin/env bash
# Resumen en español: ¿hay respaldo reciente?, ¿cabe en el disco?, ¿está encendido todo?
#   bash deploy/estado.sh        (con sudo revisa además los servicios)
# Sale con código 1 si algo necesita atención.
set -uo pipefail
# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

mal=0
ok() { echo "  BIEN   $*"; }
aviso() { echo "  AVISO  $*"; mal=1; }

hace() { # horas desde un epoch
  echo $((($(date +%s) - $1) / 3600))
}

echo "Construcasa ERP — estado al $(date '+%F %H:%M')"

exito=$(estado_get ultimo_exito)
if [ -z "$exito" ]; then
  aviso "Nunca ha habido un respaldo correcto."
else
  h=$(hace "$exito")
  if [ $(($(date +%s) - exito)) -gt $((26 * 3600)) ]; then
    aviso "El último respaldo correcto fue hace $h horas ($(date -d "@$exito" '+%F %H:%M')). Debe ser menos de 26."
  else
    ok "Último respaldo correcto hace $h horas."
  fi
fi
[ "$(estado_get ultimo_resultado)" = FALLO ] &&
  aviso "El último intento de respaldo FALLÓ. Detalle: sudo journalctl -u construcasa-respaldo -n 50"

faltan=$(estado_get archivos_faltantes)
[ "${faltan:-0}" -gt 0 ] &&
  aviso "La base menciona $faltan archivo(s) que NO están en el disco. Revisa que la carpeta esté conectada."

read -r cuando antes ahora <<<"$(estado_get alerta_archivos)"
if [ -n "${cuando:-}" ] && [ $(($(date +%s) - cuando)) -lt $((7 * 86400)) ]; then
  aviso "El $(date -d "@$cuando" '+%F') los archivos bajaron de $antes a $ahora. Confirma que sea correcto."
fi

[ -f "$STATE_DIR/restauracion-en-curso" ] &&
  aviso "Quedó una restauración a medias: $(cat "$STATE_DIR/restauracion-en-curso"). No borres nada."

prueba=$(estado_get ultima_prueba)
if [ -z "$prueba" ]; then
  aviso "Nunca se ha probado restaurar: sudo bash $DEPLOY_DIR/probar-restauracion.sh"
elif [ "$(hace "$prueba")" -gt $((35 * 24)) ]; then
  aviso "La prueba de restauración tiene más de 35 días."
else
  ok "Restauración probada hace $(($(hace "$prueba") / 24)) días."
fi

revisados=" "
for dir in / "$(carpeta_archivos)"; do
  [ -e "$dir" ] || dir=$(dirname "$dir")
  linea=$(df -P "$dir" 2>/dev/null | awk 'NR == 2 { sub("%", "", $5); print $6, $5 }')
  [ -n "$linea" ] || continue
  punto=${linea% *}
  uso=${linea##* }
  case "$revisados" in *" $punto "*) continue ;; esac
  revisados="$revisados$punto "
  if [ "$uso" -gt 70 ]; then
    aviso "El disco ($punto) está al $uso % (límite 70 %)."
  else
    ok "Disco ($punto) al $uso %."
  fi
done

if command -v docker >/dev/null && docker info >/dev/null 2>&1; then
  activos=$(dc ps --status running --services 2>/dev/null)
  for s in db api web proxy tunnel; do
    if grep -qx "$s" <<<"$activos"; then ok "Servicio $s encendido."; else aviso "Servicio $s APAGADO."; fi
  done
else
  echo "  (usa sudo para revisar también los servicios)"
fi

exit "$mal"
