#!/usr/bin/env bash
# Actualizar a la última versión:  sudo bash deploy/update.sh
# Primero respalda; si el respaldo falla, no actualiza nada.
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

# Todo dentro de main: "git pull" puede cambiar este mismo archivo mientras corre.
main() {
  pide_root
  tomar_candado
  log "Respaldando antes de actualizar…"
  bash "$DEPLOY_DIR/respaldo.sh" || morir "el respaldo falló: NO se actualizó nada. Revisa: bash deploy/estado.sh"

  log "Descargando la versión nueva…"
  git -C "$DEPLOY_DIR/.." pull --ff-only
  dc pull db proxy tunnel
  dc build --pull api web
  dc up -d --remove-orphans
  dc up -d --force-recreate proxy # para que lea el Caddyfile nuevo
  espera_sano api 300 ||
    morir "la API no arrancó tras actualizar. Revisa: cd $DEPLOY_DIR && sudo docker compose logs --tail=100 api"
  docker image prune -f >/dev/null
  dc ps
  log "Actualización terminada."
}
main "$@"
exit
