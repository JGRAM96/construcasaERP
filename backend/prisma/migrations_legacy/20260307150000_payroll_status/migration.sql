-- CreateEnum
CREATE TYPE "PayrollStatus" AS ENUM ('draft', 'review', 'closed');

-- AlterTable
ALTER TABLE "payrolls" ADD COLUMN "status" "PayrollStatus" NOT NULL DEFAULT 'draft';
