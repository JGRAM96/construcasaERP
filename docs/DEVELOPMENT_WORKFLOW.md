# Tuvia CRM — Development Workflow

## Actual Workflow

1. **Cursor prompt → code** — Main development flow
2. **Git commit → push** — Version control
3. **Render deploy** — Auto-deploy on push (if configured)
4. **Supabase SQL editor** — When schema changes are needed outside Prisma

---

## Prisma Strategy

### Migrate vs Deploy

- **`prisma migrate dev`**: Local dev; creates new migrations, applies them
- **`prisma migrate deploy`**: Production; applies existing migrations only
- **`prisma migrate resolve`**: Mark migration as applied/rolled back when needed

### When to Use SQL Instead of Prisma

- **Supabase-specific**: RLS, triggers, functions
- **Manual fixes**: After drift, data corrections
- **Quick changes**: When Prisma migration is not ready

### Best Practice

- Prefer Prisma migrations for schema changes
- Use `DIRECT_DATABASE_URL` for migrations

---

## Environment Variables

### Backend

- `DATABASE_URL` — Pooler (runtime)
- `DIRECT_DATABASE_URL` — Direct (migrations)
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` — Storage, auth
- `PORT` — Default 10000

### Frontend

- `NEXT_PUBLIC_API_URL` — Backend API base
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Auth

---

## Run Locally

```bash
# Backend
cd backend && npm run dev

# Frontend
cd frontend && npm run dev
```

---

## Deploy

- **Render**: Connect repo; set env vars; build commands
- **Backend**: `cd backend && npm install && npm run build && npm start`
- **Frontend**: `cd frontend && npm install && npm run build && npm start` (or static export)
