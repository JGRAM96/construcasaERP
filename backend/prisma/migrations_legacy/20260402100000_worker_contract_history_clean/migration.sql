-- Alinear `contract_templates_custom.id` con UUID para FKs coherentes (versiones + worker_contracts.template_id).
ALTER TABLE "contract_template_versions" DROP CONSTRAINT IF EXISTS "contract_template_versions_template_id_fkey";

ALTER TABLE "contract_templates_custom" ALTER COLUMN "id" SET DATA TYPE UUID USING ("id"::uuid);

ALTER TABLE "contract_template_versions" ADD CONSTRAINT "contract_template_versions_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "contract_templates_custom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "worker_contracts" (
    "id" TEXT NOT NULL,
    "worker_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "template_id" UUID,
    "pdf_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "worker_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "worker_contracts_worker_id_idx" ON "worker_contracts"("worker_id");

-- AddForeignKey
ALTER TABLE "worker_contracts" ADD CONSTRAINT "worker_contracts_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worker_contracts" ADD CONSTRAINT "worker_contracts_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worker_contracts" ADD CONSTRAINT "worker_contracts_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "contract_templates_custom"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "worker_contracts" (
  "id",
  "worker_id",
  "project_id",
  "template_id",
  "pdf_url",
  "created_at"
)
SELECT
  gen_random_uuid()::text,
  c."worker_id",
  c."project_id",
  CASE
    WHEN NULLIF(TRIM(c."form_data"->>'templateId'), '') IS NOT NULL
    THEN NULLIF(TRIM(c."form_data"->>'templateId'), '')::uuid
    ELSE NULL
  END,
  c."pdf_path",
  c."created_at"
FROM "contracts" c
WHERE c."worker_id" IS NOT NULL
  AND c."project_id" IS NOT NULL
  AND c."pdf_path" IS NOT NULL
  AND TRIM(c."pdf_path") <> '';
