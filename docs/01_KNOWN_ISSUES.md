# KNOWN ISSUES & PATTERNS

## Prisma

### Problema
- Migraciones fallan:
  - tablas ya existen
  - columnas duplicadas

### Solución usada
- prisma migrate resolve --applied
- SQL manual en Supabase

---

## Tipos Decimal

### Problema
- Prisma usa Decimal
- Frontend espera number

### Solución
Siempre convertir:

```ts
Number(value)
Recharts
Problema

Tooltip rompe build

Solución

Eliminados Tooltips

No críticos

Service Worker
Problema

PDFs fallan

Solución

NetworkOnly en rutas de PDF

Drift DB
Problema

DB ≠ Prisma schema

Solución

SQL directo cuando sea necesario