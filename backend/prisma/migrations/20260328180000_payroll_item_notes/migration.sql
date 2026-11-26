-- Comentarios opcionales por concepto en ítems de nómina (Supabase / PostgreSQL).
-- IF NOT EXISTS: idempotente si se reaplica en entornos ya migrados.

ALTER TABLE "payroll_items" ADD COLUMN IF NOT EXISTS "notes" TEXT;
