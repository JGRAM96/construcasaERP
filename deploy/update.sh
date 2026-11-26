#!/usr/bin/env bash
# Actualizar a la última versión del repo.
set -euo pipefail
cd "$(dirname "$0")"
git pull --ff-only
docker compose up -d --build
docker image prune -f >/dev/null
docker compose ps
