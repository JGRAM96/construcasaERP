# Construcasa ERP — API (Express + Prisma + Playwright/Chromium para PDF)
# Contexto de build: raíz del repo (para incluir /data con los catálogos iniciales).
FROM node:22-bookworm-slim
WORKDIR /app
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --ignore-scripts && npx playwright install --with-deps chromium && npm cache clean --force

COPY backend/ ./
COPY data/ ./data/
RUN npx prisma generate && npx tsc

ENV NODE_ENV=production \
    PORT=3001 \
    DATA_DIR=/app/data \
    TEMPLATES_DIR=/app/templates
EXPOSE 3001
# Aplica migraciones pendientes y arranca la API.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/app.js"]
