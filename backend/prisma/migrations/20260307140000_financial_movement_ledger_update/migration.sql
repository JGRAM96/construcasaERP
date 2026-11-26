-- AlterTable financial_movements: add organization_id, concept; migrate type enum

-- Step 1: Add organization_id (nullable first), backfill from project
ALTER TABLE "financial_movements" ADD COLUMN IF NOT EXISTS "organization_id" UUID;
UPDATE "financial_movements" fm
SET "organization_id" = p."organization_id"
FROM "projects" p
WHERE fm."project_id" = p."id" AND fm."organization_id" IS NULL;
ALTER TABLE "financial_movements" ALTER COLUMN "organization_id" SET NOT NULL;

-- Step 2: Add concept (from category)
ALTER TABLE "financial_movements" ADD COLUMN IF NOT EXISTS "concept" TEXT;
UPDATE "financial_movements" SET "concept" = COALESCE("category", '') WHERE "concept" IS NULL;
ALTER TABLE "financial_movements" ALTER COLUMN "concept" SET NOT NULL;

-- Step 3: Create new enum
CREATE TYPE "FinancialMovementType_new" AS ENUM ('payroll', 'material', 'expense', 'adjustment');

-- Step 4: Add type_new, migrate values (MATERIAL->material, LABOR->payroll, OTHER->expense)
ALTER TABLE "financial_movements" ADD COLUMN "type_new" "FinancialMovementType_new";
UPDATE "financial_movements" SET "type_new" = 
  CASE "type"::text 
    WHEN 'MATERIAL' THEN 'material'::"FinancialMovementType_new"
    WHEN 'LABOR' THEN 'payroll'::"FinancialMovementType_new"
    ELSE 'expense'::"FinancialMovementType_new"
  END;
ALTER TABLE "financial_movements" ALTER COLUMN "type_new" SET NOT NULL;

-- Step 5: Drop old type, rename type_new
ALTER TABLE "financial_movements" DROP COLUMN "type";
ALTER TABLE "financial_movements" RENAME COLUMN "type_new" TO "type";

-- Step 6: Drop category, reference_type
ALTER TABLE "financial_movements" DROP COLUMN IF EXISTS "category";
ALTER TABLE "financial_movements" DROP COLUMN IF EXISTS "reference_type";

-- Step 7: Drop old enum, rename new enum
DROP TYPE "FinancialMovementType";
ALTER TYPE "FinancialMovementType_new" RENAME TO "FinancialMovementType";
