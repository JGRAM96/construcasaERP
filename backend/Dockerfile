# Construcasa ERP — API (Express + Prisma + Playwright/Chromium para PDF)
# Contexto de build: raíz del repo (para incluir /data con los catálogos iniciales).
FROM node:22-bookworm-slim
WORKDIR /app
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    CHECKPOINT_DISABLE=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --ignore-scripts && npx playwright install --with-deps chromium && npm cache clean --force

COPY backend/ ./
COPY data/ ./data/
# "prisma -v" deja descargados todos los motores: en ejecución el usuario no puede escribir en /app.
RUN npx prisma generate && npx prisma -v && npx tsc

# Usuario sin privilegios. El mismo UID es dueño de /srv/construcasa/files en el host (install.sh).
RUN groupadd --gid 10001 app && useradd --uid 10001 --gid 10001 --create-home app \
    && mkdir -p /data/files && chown 10001:10001 /data/files

ENV NODE_ENV=production \
    PORT=3001 \
    DATA_DIR=/app/data \
    TEMPLATES_DIR=/app/templates \
    STORAGE_DIR=/data/files \
    HOME=/home/app
USER 10001:10001
EXPOSE 3001
# Aplica migraciones pendientes y arranca la API.
CMD ["sh", "-c", "node node_modules/prisma/build/index.js migrate deploy && exec node dist/app.js"]
