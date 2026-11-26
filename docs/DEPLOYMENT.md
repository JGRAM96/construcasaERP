# TUVIA — Deployment Configuration

**Last updated:** March 2026

## Platforms

| Component | Platform | URL / Notes                    |
|-----------|----------|---------------------------------|
| Frontend | Render   | https://tuvia.onrender.com     |
| Backend  | Render   | https://tuvia-api.onrender.com  |
| Database | Supabase | PostgreSQL                      |
| Auth     | Supabase | JWT, sessions                   |
| Storage  | Supabase | PDF storage                     |

## Backend (Render)

### Build Command
```bash
cd backend && npm install && npm run build
```

### Build Script
```
prisma generate && tsc && node scripts/installPlaywrightChromium.mjs
```

- **prisma generate** — Generates Prisma Client
- **tsc** — Compiles TypeScript
- **playwright** — Installs Chromium for PDF generation during build, not on every server restart

### Start Command
```bash
cd backend && npm start
```

### Start Script
```
node scripts/startRender.mjs
```

`startRender.mjs` fija `PLAYWRIGHT_BROWSERS_PATH=0`, verifica que Chromium exista y solo lo instala en runtime si el binario no está disponible. Esto evita que un reinicio normal falle por la caché de Playwright de Render.

> Migrations do **not** run on startup. Supabase blocks direct connections from Render. Migrations must be run manually from a dev environment with database access.

### Environment Variables (Render)

| Variable              | Description                                          |
|-----------------------|------------------------------------------------------|
| DATABASE_URL          | Supabase pooler (port 6543) — **runtime** connections |
| DIRECT_DATABASE_URL   | Supabase direct (port 5432) — **migrations only**; not used at runtime |
| SUPABASE_URL          | Supabase project URL                                 |
| SUPABASE_ANON_KEY     | Supabase anon key                                    |
| PORT                  | Set automatically by Render; server uses `Number(process.env.PORT) \|\| 10000` |
| PLAYWRIGHT_BROWSERS_PATH | Recommended value: `0`. Keeps Chromium resolved from the deployed package instead of Render cache. |

> **Two database URLs:** The app uses Supabase's pooler (6543) for runtime. Prisma migrations require the direct connection (5432). See [MIGRATIONS.md](./MIGRATIONS.md) for details.

### Server Binding
- Server listens on `0.0.0.0` to allow Render to detect open ports
- Health check: `GET /health`

## Database (Supabase)

### Connection (Two URLs)

| URL                  | Use            | Port | Notes                             |
|----------------------|----------------|------|-----------------------------------|
| `DATABASE_URL`       | Runtime        | 6543 | Supabase pooler (PgBouncer)       |
| `DIRECT_DATABASE_URL`| Migrations     | 5432 | Direct connection; schema changes  |

The pooler (6543) does **not** support `CREATE`, `ALTER`, or `DROP` statements. Prisma uses `directUrl` automatically when running migrations.

### Migrations

Run migrations from a machine that can reach Supabase's direct port (5432). See [MIGRATIONS.md](./MIGRATIONS.md) for production migration instructions.

## Frontend (Render)

### Environment Variables
| Variable               | Description                    |
|------------------------|--------------------------------|
| NEXT_PUBLIC_API_URL     | Backend API URL (e.g. https://tuvia-api.onrender.com) |
| NEXT_PUBLIC_SUPABASE_URL | Supabase project URL        |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Supabase anon key      |

## CORS

Allowed origins:
- `http://localhost:3000`
- `http://localhost:3001`
- `https://tuvia.onrender.com`

## Known Deployment Constraints

1. **Migrations** — Must be run manually; not on Render startup
2. **Puppeteer** — Chrome installed during build; may require specific Render instance type
3. **Port** — Render sets `PORT`; app binds to `0.0.0.0`
