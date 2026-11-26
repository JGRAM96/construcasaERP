-- CreateTable
CREATE TABLE "contract_templates_custom" (
    "id" TEXT NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "variables" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_templates_custom_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "contract_templates_custom" ADD CONSTRAINT "contract_templates_custom_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
