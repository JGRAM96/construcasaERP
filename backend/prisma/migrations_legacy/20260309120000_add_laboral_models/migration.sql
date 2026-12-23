-- CreateTable
CREATE TABLE "clause_variables_laboral" (
    "id" TEXT NOT NULL,
    "variable" TEXT NOT NULL,
    "label" TEXT NOT NULL,

    CONSTRAINT "clause_variables_laboral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_templates_laboral" (
    "id" TEXT NOT NULL,
    "template_name" TEXT NOT NULL,
    "contract_type" TEXT NOT NULL,
    "clause_codes" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_templates_laboral_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_archetypes_laboral" (
    "id" TEXT NOT NULL,
    "clause_code" TEXT NOT NULL,
    "contract_type" TEXT NOT NULL,
    "status" TEXT NOT NULL,

    CONSTRAINT "contract_archetypes_laboral_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "clause_variables_laboral_variable_key" ON "clause_variables_laboral"("variable");

-- CreateIndex
CREATE UNIQUE INDEX "contract_templates_laboral_contract_type_key" ON "contract_templates_laboral"("contract_type");

-- CreateIndex
CREATE UNIQUE INDEX "contract_archetypes_laboral_clause_code_contract_type_key" ON "contract_archetypes_laboral"("clause_code", "contract_type");
