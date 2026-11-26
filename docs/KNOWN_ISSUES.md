# Tuvia CRM — Known Issues

## Prisma / Migrations

### Migration Conflicts

- **Duplicate tables/columns**: Some migrations may have created duplicate or conflicting schema changes
- **Supabase drift**: Manual SQL in Supabase may diverge from Prisma migrations
- **Resolution**: Use `prisma migrate resolve` when needed; prefer `prisma migrate deploy` for production

### DIRECT_DATABASE_URL

- **Required for migrations**: `prisma migrate` needs `DIRECT_DATABASE_URL` (port 5432)
- **Error**: "Environment variable not found: DIRECT_DATABASE_URL" when running migrations
- **Fix**: Add to `.env`; use Supabase direct connection string

---

## Supabase vs Prisma

- **Pooler (6543)**: Runtime queries only; no schema changes
- **Direct (5432)**: Migrations only
- **Drift**: If Supabase SQL was run manually, Prisma schema may not match

---

## Recharts Typing

- **Issue**: `Tooltip formatter` type `ValueType` (number | string | undefined) conflicts with strict `(v: number)` typing
- **Fix applied**: Removed all `<Tooltip` components from charts
- **Alternative**: Use `tooltipFormatters.ts` with proper type guards if re-adding Tooltips

---

## Service Worker / Cache

- **PWA**: Manifest and workbox may cache old assets
- **Issue**: Users may see stale frontend after deploy
- **Mitigation**: Version assets, cache busting, or disable SW in dev

---

## Decimal vs Number

- **Prisma**: Returns `Decimal` for `@db.Decimal` fields
- **Frontend**: Expects `number`; use `toNumber()` or `Number()` conversion
- **API**: Serialization may send Decimal as string; frontend must parse

---

## Other

- **CORS**: Allowed origins hardcoded; add new domains if needed
- **Render**: Cold starts may cause slow first request
