-- Dynamic Clause Engine: reemplazar Clause, agregar ClauseVariable y ContractArchetype

-- Paso 1: Eliminar tabla clauses antigua (los datos se repoblarán desde CSV)
DROP TABLE IF EXISTS "clauses";

-- Paso 2: Crear tabla clauses con nueva estructura
CREATE TABLE "clauses" (
    "id" TEXT NOT NULL,
    "clause_code" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "clause_text" TEXT NOT NULL,
    "contract_types" TEXT[] NOT NULL,
    "type_sat" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clauses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "clauses_clause_code_key" ON "clauses"("clause_code");

-- Paso 3: Crear tabla clause_variables
CREATE TABLE "clause_variables" (
    "id" TEXT NOT NULL,
    "variable" TEXT NOT NULL,
    "label" TEXT NOT NULL,

    CONSTRAINT "clause_variables_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "clause_variables_variable_key" ON "clause_variables"("variable");

-- Paso 4: Crear tabla contract_archetypes
CREATE TABLE "contract_archetypes" (
    "id" TEXT NOT NULL,
    "clause_code" TEXT NOT NULL,
    "precio_alzado" TEXT,
    "administracion" TEXT,
    "remodelacion" TEXT,
    "obra_parcial" TEXT,
    "servicios_tecnicos" TEXT,
    "destajista" TEXT,
    "subcontratista" TEXT,

    CONSTRAINT "contract_archetypes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "contract_archetypes_clause_code_key" ON "contract_archetypes"("clause_code");
