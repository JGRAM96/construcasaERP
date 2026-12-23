-- CreateTable
CREATE TABLE "quick_contract_sections" (
    "id" TEXT NOT NULL,
    "section_code" TEXT NOT NULL,
    "section_title" TEXT NOT NULL,
    "order" INTEGER NOT NULL,

    CONSTRAINT "quick_contract_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quick_contract_clauses" (
    "id" TEXT NOT NULL,
    "clause_code" TEXT NOT NULL,
    "section_code" TEXT NOT NULL,
    "clause_title" TEXT NOT NULL,
    "clause_text" TEXT NOT NULL,
    "order" INTEGER NOT NULL,

    CONSTRAINT "quick_contract_clauses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quick_contract_variables" (
    "id" TEXT NOT NULL,
    "variable" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "source" TEXT NOT NULL,

    CONSTRAINT "quick_contract_variables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quick_contract_form_fields" (
    "id" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL,
    "step" INTEGER NOT NULL,
    "placeholder" TEXT,

    CONSTRAINT "quick_contract_form_fields_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "quick_contract_sections_section_code_key" ON "quick_contract_sections"("section_code");

-- CreateIndex
CREATE UNIQUE INDEX "quick_contract_clauses_clause_code_key" ON "quick_contract_clauses"("clause_code");

-- CreateIndex
CREATE UNIQUE INDEX "quick_contract_variables_variable_key" ON "quick_contract_variables"("variable");

-- CreateIndex
CREATE UNIQUE INDEX "quick_contract_form_fields_field_key" ON "quick_contract_form_fields"("field");
