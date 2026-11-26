# Database Migrations

**Last updated:** March 2026

## Overview

The application uses **Supabase** for PostgreSQL. Supabase provides two connection types:

| Connection    | Port | Use                      | Schema changes |
|---------------|------|--------------------------|----------------|
| **Pooler**    | 6543 | Runtime (app queries)    | ❌ Not supported |
| **Direct**    | 5432 | Migrations only          | ✅ Supported    |

Prisma must use the **direct connection** for migrations because the pooler (PgBouncer) does not allow `CREATE`, `ALTER`, or `DROP` statements.

## Two Database URLs

Configure both URLs in your environment:

| Variable              | Connection | Purpose                                   |
|-----------------------|------------|-------------------------------------------|
| `DATABASE_URL`        | Pooler     | Runtime — used by the app for all queries |
| `DIRECT_DATABASE_URL` | Direct     | Migrations — used only by `prisma migrate`|

### Example (Supabase)

In Supabase Dashboard → **Settings** → **Database**, you will see:

- **Connection pooling** (Transaction mode) → `postgresql://...@...:6543/postgres`
- **Direct connection** → `postgresql://...@...:5432/postgres`

Use the pooling URL for `DATABASE_URL` and the direct URL for `DIRECT_DATABASE_URL`.

For local development with Supabase, both can point to the same direct URL if you are not using pooling locally.

## Prisma Schema

The schema already configures both URLs:

```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_DATABASE_URL")
}
```

- **`url`** — Used at runtime; Prisma Client uses this for queries.
- **`directUrl`** — Used automatically by `prisma migrate deploy` and `prisma migrate dev` for schema changes.

## Running Migrations in Production

### Prerequisites

1. Your machine must be able to reach Supabase on port **5432** (direct connection).
2. `DIRECT_DATABASE_URL` must be set to the Supabase **direct connection string** (port 5432).
3. If Supabase has IP allowlisting, your IP must be allowed, or use Supabase's connection pooler bypass if available.

### Steps

1. **Set environment variables** for the production database:

   ```bash
   export DATABASE_URL="postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres?pgbouncer=true"
   export DIRECT_DATABASE_URL="postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:5432/postgres"
   ```

   Or load from a `.env` file in `backend/` that contains both variables.

2. **Run migrations** from the backend directory:

   ```bash
   cd backend
   npx prisma migrate deploy
   ```

3. Prisma will use `DIRECT_DATABASE_URL` automatically for the migration. No extra flags needed.

### From Render (Alternative)

If you deploy on Render and want to run migrations from a one-off job:

1. Add `DIRECT_DATABASE_URL` to Render's environment (same value as `DATABASE_URL` but with port 5432).
2. Create a **Background Worker** or **Shell** one-off job with:
   ```bash
   cd backend && npx prisma migrate deploy
   ```
3. Ensure the job has network access to Supabase port 5432 (Render may restrict this; test first).

### Verifying

After running migrations:

```bash
npx prisma migrate status
```

This shows which migrations have been applied.

## Local Development

For local development:

```bash
cd backend
# Ensure .env has both DATABASE_URL and DIRECT_DATABASE_URL
npx prisma migrate dev    # Creates new migrations, applies them
npx prisma migrate deploy # Applies existing migrations (no new files)
```

## Troubleshooting

| Error | Cause | Solution |
|-------|-------|----------|
| `schema changes are not supported` | Using pooler (6543) for migrations | Use `DIRECT_DATABASE_URL` (5432); ensure `directUrl` is set in schema |
| `Connection refused` on 5432 | Firewall or Supabase network rules | Check Supabase IP allowlist; use local/vpn that can reach 5432 |
| `DIRECT_DATABASE_URL` not set | Missing env variable | Add to `.env` or export before running `prisma migrate deploy` |
| `P3009` failed migration `20260324000000_worker_contract_history` | Migración antigua eliminada del repo pero registrada como fallida en la BD | Tras quitar la carpeta rota: `npx prisma migrate resolve --rolled-back 20260324000000_worker_contract_history` (con `DIRECT_DATABASE_URL`), luego `npx prisma migrate deploy` para aplicar `20260402100000_worker_contract_history_clean`. |
