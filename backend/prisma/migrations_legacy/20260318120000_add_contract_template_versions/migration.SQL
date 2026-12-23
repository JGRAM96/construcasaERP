-- Historial de HTML de plantillas personalizadas (snapshot antes de cada PATCH).

CREATE TABLE "contract_template_versions" (
    "id" TEXT NOT NULL,
    "template_id" UUID NOT NULL,
    "html" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_template_versions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "contract_template_versions_template_id_idx" ON "contract_template_versions"("template_id");

ALTER TABLE "contract_template_versions" ADD CONSTRAINT "contract_template_versions_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "contract_templates_custom"("id") ON DELETE CASCADE ON UPDATE CASCADE;
