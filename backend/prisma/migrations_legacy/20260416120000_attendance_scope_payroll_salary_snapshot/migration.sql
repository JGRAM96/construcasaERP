-- Asistencia: alcance explícito opcional (transición, sin NOT NULL)
ALTER TABLE "attendances" ADD COLUMN "project_id" TEXT;
ALTER TABLE "attendances" ADD COLUMN "organization_id" UUID;

CREATE INDEX "idx_attendances_project_id" ON "attendances"("project_id");
CREATE INDEX "idx_attendances_organization_id" ON "attendances"("organization_id");

-- payroll_items: snapshot de salario semanal (histórico)
ALTER TABLE "payroll_items" ADD COLUMN "weekly_salary_snapshot" DECIMAL(15,2);

-- Backfill: organismo desde el trabajador
UPDATE "attendances" a
SET "organization_id" = w."organization_id"
FROM "workers" w
WHERE w."id" = a."worker_id"
  AND a."organization_id" IS NULL;

-- Backfill: un proyecto por trabajador (asignación más antigua), cuando hay asignación
UPDATE "attendances" a
SET "project_id" = sub."project_id"
FROM (
  SELECT DISTINCT ON (wp."worker_id") wp."worker_id", wp."project_id"
  FROM "worker_projects" wp
  ORDER BY wp."worker_id", wp."assigned_at" ASC
) sub
WHERE sub."worker_id" = a."worker_id"
  AND a."project_id" IS NULL;

-- Backfill: snapshot = salario actual del trabajador (filas existentes)
UPDATE "payroll_items" pi
SET "weekly_salary_snapshot" = w."weekly_salary"
FROM "workers" w
WHERE w."id" = pi."worker_id"
  AND pi."weekly_salary_snapshot" IS NULL;

-- FKs (compat: ON DELETE SET NULL en columnas opcionales)
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
