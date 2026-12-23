#!/usr/bin/env bash
# Actualizar a la última versión:  sudo bash deploy/update.sh
# Primero respalda; si el respaldo falla, no actualiza nada.
set -euo pipefail
# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

REPO="$DEPLOY_DIR/.."

imagen_en_uso() { # imagen_en_uso servicio
  local id
  id=$(dc ps -aq "$1" 2>/dev/null) || return 0
  [ -z "$id" ] || docker inspect -f '{{.Image}}' "$id"
}

migraciones() {
  db_sql -d "$DB_NAME" -c 'SELECT migration_name, finished_at IS NOT NULL FROM _prisma_migrations ORDER BY 1'
}

web_responde() {
  local _
  for _ in $(seq 30); do
    dc exec -T web node -e "fetch('http://127.0.0.1:3000/favicon.ico').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))" </dev/null &&
      return 0
    sleep 2
  done
  return 1
}

aplicar() {
  dc pull db proxy tunnel &&
    dc build --pull api web &&
    dc up -d --remove-orphans &&
    dc up -d --force-recreate proxy && # para que lea el Caddyfile nuevo
    espera_sano api 300 &&
    web_responde
}

volver() { # volver commit
  log "La versión nueva no quedó sana. Regresando a la anterior…" >&2
  git -C "$REPO" reset --keep "$1" &&
    docker tag construcasa-api:anterior construcasa-api:latest &&
    docker tag construcasa-web:anterior construcasa-web:latest &&
    dc up -d --no-build --remove-orphans --force-recreate api web proxy &&
    espera_sano api 300
}

# Todo dentro de main: "git pull" puede cambiar este mismo archivo mientras corre.
main() {
  local previo copia img_api img_web antes despues
  pide_root
  tomar_candado
  preparar_restic
  log "Respaldando antes de actualizar…"
  bash "$DEPLOY_DIR/respaldo.sh" || morir "el respaldo falló: NO se actualizó nada. Revisa: bash deploy/estado.sh"
  copia=$(ultima_copia antes-restaurar incompleta)

  previo=$(git -C "$REPO" rev-parse HEAD)
  img_api=$(imagen_en_uso api)
  img_web=$(imagen_en_uso web)
  if [ -z "$img_api" ] || [ -z "$img_web" ]; then
    morir "api o web no existen; no habría versión a la cual regresar. Ejecuta primero install.sh."
  fi
  docker tag "$img_api" construcasa-api:anterior
  docker tag "$img_web" construcasa-web:anterior
  antes=$(migraciones)

  log "Descargando la versión nueva…"
  git -C "$REPO" pull --ff-only

  if aplicar; then
    docker image prune -f >/dev/null
    dc ps
    log "Actualización terminada."
    return 0
  fi

  despues=$(migraciones) || despues=desconocido
  if volver "$previo"; then
    log "Quedó funcionando la versión anterior." >&2
  else
    log "La versión anterior TAMPOCO arrancó. Revisa: cd $DEPLOY_DIR && sudo docker compose logs --tail=100 api" >&2
  fi
  if [ "$antes" != "$despues" ]; then
    cat >&2 <<AVISO

IMPORTANTE: la actualización alcanzó a CAMBIAR LA BASE DE DATOS antes de fallar.
Para dejar la base como estaba, restaura el respaldo que se hizo hace un momento:

    sudo bash $DEPLOY_DIR/restore.sh $copia

(Se perdería lo capturado desde ese momento. No vuelvas a actualizar hasta revisar el fallo.)
AVISO
  fi
  return 1
}
main "$@"
exit
