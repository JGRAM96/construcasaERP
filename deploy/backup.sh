#!/usr/bin/env bash
# Respaldo semanal de la base de datos (pg_dump) en /opt/construcasa-backups.
# Conserva los últimos 8. Lo programa install.sh (domingos 3:00 am).
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env; set +a
DEST=/opt/construcasa-backups
mkdir -p "$DEST"
STAMP=$(date +%Y-%m-%d_%H%M)
docker run --rm -e PGSSLMODE=require postgres:17-alpine \
  pg_dump "$DIRECT_DATABASE_URL" --no-owner --no-privileges --format=custom \
  > "$DEST/construcasa_$STAMP.dump"
ls -1t "$DEST"/construcasa_*.dump | tail -n +9 | xargs -r rm -f
echo "Respaldo listo: $DEST/construcasa_$STAMP.dump ($(du -h "$DEST/construcasa_$STAMP.dump" | cut -f1))"
