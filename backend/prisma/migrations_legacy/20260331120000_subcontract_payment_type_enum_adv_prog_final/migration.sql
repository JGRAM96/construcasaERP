-- Migrate SubcontractPaymentType from Spanish labels to canonical enum (ADVANCE, PROGRESS, FINAL).

ALTER TYPE "SubcontractPaymentType" RENAME TO "SubcontractPaymentType_old";

CREATE TYPE "SubcontractPaymentType" AS ENUM ('ADVANCE', 'PROGRESS', 'FINAL');

ALTER TABLE "subcontract_payments"
  ALTER COLUMN "type" DROP DEFAULT;

ALTER TABLE "subcontract_payments"
  ALTER COLUMN "type" TYPE "SubcontractPaymentType"
  USING (
    CASE ("type"::text)
      WHEN 'anticipo' THEN 'ADVANCE'::"SubcontractPaymentType"
      WHEN 'avance' THEN 'ADVANCE'::"SubcontractPaymentType"
      WHEN 'finiquito' THEN 'FINAL'::"SubcontractPaymentType"
      ELSE 'ADVANCE'::"SubcontractPaymentType"
    END
  );

DROP TYPE "SubcontractPaymentType_old";
