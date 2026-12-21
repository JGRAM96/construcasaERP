#!/usr/bin/env bash
# Instalación de Construcasa ERP en una PC virtual Ubuntu/Debian nueva.
# Uso (como root, dentro del repo clonado):  bash deploy/install.sh
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "Falta deploy/.env. Copia deploy/.env.example a deploy/.env y llénalo." >&2
  exit 1
fi

# 1) Memoria swap de 2 GB (ayuda al generar PDF con 4 GB de RAM)
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# 2) Docker
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi

# 3) Firewall: solo SSH. La app entra por el túnel de Cloudflare, sin puertos abiertos.
#    En Oracle Cloud la imagen ya trae reglas de iptables propias: no se toca.
if [ -f /etc/iptables/rules.v4 ]; then
  echo "Firewall de la imagen (Oracle) detectado: se deja como está."
elif command -v ufw >/dev/null; then
  ufw allow OpenSSH >/dev/null; ufw --force enable >/dev/null
fi

# 4) Construir y arrancar
docker compose up -d --build

# 5) Respaldo semanal (domingo 3:00 am)
chmod +x backup.sh
( crontab -l 2>/dev/null | grep -v construcasa-backup; echo "0 3 * * 0 $(pwd)/backup.sh >> /var/log/construcasa-backup.log 2>&1 # construcasa-backup" ) | crontab -

echo
echo "Listo. Revisa el estado con:  docker compose -f $(pwd)/docker-compose.yml ps"
echo "Prueba un respaldo ahora con: $(pwd)/backup.sh"
