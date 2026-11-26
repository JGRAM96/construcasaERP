-- Datos de bienvenida: marcar filas sembradas automáticamente (editable/borrable por el usuario).
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "is_demo_seed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "workers" ADD COLUMN IF NOT EXISTS "is_demo_seed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "attendances" ADD COLUMN IF NOT EXISTS "is_demo_seed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "payrolls" ADD COLUMN IF NOT EXISTS "is_demo_seed" BOOLEAN NOT NULL DEFAULT false;
