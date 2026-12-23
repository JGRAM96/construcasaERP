-- Alinear organization_id del ledger con el proyecto (fuente de verdad) antes de la FK compuesta.
UPDATE "financial_movements" AS fm
SET "organization_id" = p."organization_id"
FROM "projects" AS p
WHERE fm."project_id" = p."id"
  AND fm."organization_id" IS DISTINCT FROM p."organization_id";

-- Requerido para FK compuesta (Prisma: @@unique([id, organizationId]) en Project).
CREATE UNIQUE INDEX "projects_id_organization_id_key" ON "projects" ("id", "organization_id");

ALTER TABLE "financial_movements" DROP CONSTRAINT "financial_movements_project_id_fkey";

ALTER TABLE "financial_movements" ADD CONSTRAINT "financial_movements_project_id_organization_id_fkey"
  FOREIGN KEY ("project_id", "organization_id") REFERENCES "projects" ("id", "organization_id")
  ON DELETE CASCADE ON UPDATE CASCADE;
