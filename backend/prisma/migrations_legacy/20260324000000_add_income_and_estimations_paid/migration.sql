-- AlterEnum: Add 'income' to FinancialMovementType
ALTER TYPE "FinancialMovementType" ADD VALUE 'income';

-- AlterTable: Add subtype to financial_movements
ALTER TABLE "financial_movements" ADD COLUMN IF NOT EXISTS "subtype" TEXT;

-- AlterTable: Add is_paid to estimations
ALTER TABLE "estimations" ADD COLUMN "is_paid" BOOLEAN NOT NULL DEFAULT false;
