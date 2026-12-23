-- Remove PayrollStatus.review; only draft | closed.
-- Legacy rows in review become draft.

UPDATE "payrolls" SET "status" = 'draft' WHERE "status"::text = 'review';

CREATE TYPE "PayrollStatus_new" AS ENUM ('draft', 'closed');

ALTER TABLE "payrolls" ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "payrolls" ALTER COLUMN "status" TYPE "PayrollStatus_new" USING (
  CASE
    WHEN "status"::text = 'closed' THEN 'closed'::"PayrollStatus_new"
    ELSE 'draft'::"PayrollStatus_new"
  END
);

DROP TYPE "PayrollStatus";

ALTER TYPE "PayrollStatus_new" RENAME TO "PayrollStatus";

ALTER TABLE "payrolls" ALTER COLUMN "status" SET DEFAULT 'draft'::"PayrollStatus";
