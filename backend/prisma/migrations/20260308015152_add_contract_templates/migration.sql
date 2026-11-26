-- CreateTable
CREATE TABLE "contract_templates" (
    "id" TEXT NOT NULL,
    "template_name" TEXT NOT NULL,
    "contract_type" TEXT NOT NULL,
    "clause_codes" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_templates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "contract_templates_contract_type_key" ON "contract_templates"("contract_type");
