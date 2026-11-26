-- Alinear organization_id con el proyecto (multi-tenant)
UPDATE "attendances" a
SET "organization_id" = p."organization_id"
FROM "projects" p
WHERE p."id" = a."project_id"
  AND a."organization_id" IS DISTINCT FROM p."organization_id";

-- Completar org desde trabajador
UPDATE "attendances" a
SET "organization_id" = w."organization_id"
FROM "workers" w
WHERE w."id" = a."worker_id"
  AND a."organization_id" IS NULL;

-- Completar proyecto desde primera asignación
UPDATE "attendances" a
SET "project_id" = sub."project_id"
FROM (
  SELECT DISTINCT ON (wp."worker_id") wp."worker_id", wp."project_id"
  FROM "worker_projects" wp
  ORDER BY wp."worker_id", wp."assigned_at" ASC
) sub
WHERE sub."worker_id" = a."worker_id"
  AND a."project_id" IS NULL;

-- Filas sin obra/org válida
DELETE FROM "attendances"
WHERE "project_id" IS NULL OR "organization_id" IS NULL;

-- Alinear de nuevo con projects (fuente de verdad de org en obra)
UPDATE "attendances" a
SET "organization_id" = p."organization_id"
FROM "projects" p
WHERE p."id" = a."project_id";

-- payroll_items: rate diario congelado
ALTER TABLE "payroll_items" ADD COLUMN "daily_rate_snapshot" DECIMAL(15,2);

UPDATE "payroll_items"
SET "daily_rate_snapshot" = "weekly_salary_snapshot" / 7.0
WHERE "daily_rate_snapshot" IS NULL AND "weekly_salary_snapshot" IS NOT NULL;

-- Quitar unique y FKs viejos de asistencia
DROP INDEX IF EXISTS "idx_attendances_project_id";
DROP INDEX IF EXISTS "idx_attendances_organization_id";
ALTER TABLE "attendances" DROP CONSTRAINT IF EXISTS "attendances_worker_id_date_key";
ALTER TABLE "attendances" DROP CONSTRAINT IF EXISTS "attendances_project_id_fkey";
ALTER TABLE "attendances" DROP CONSTRAINT IF EXISTS "attendances_organization_id_fkey";

ALTER TABLE "attendances" ALTER COLUMN "project_id" SET NOT NULL;
ALTER TABLE "attendances" ALTER COLUMN "organization_id" SET NOT NULL;

CREATE UNIQUE INDEX "attendances_worker_id_project_id_date_key" ON "attendances"("worker_id", "project_id", "date");

ALTER TABLE "attendances" ADD CONSTRAINT "attendances_project_id_organization_id_fkey" FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects"("id", "organization_id") ON DELETE CASCADE ON UPDATE NO ACTION;
