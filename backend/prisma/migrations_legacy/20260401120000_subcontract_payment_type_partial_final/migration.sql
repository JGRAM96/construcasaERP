-- Align SubcontractPaymentType with Postgres enum: only `partial` and `final`.

ALTER TYPE "SubcontractPaymentType" RENAME TO "SubcontractPaymentType_old";

CREATE TYPE "SubcontractPaymentType" AS ENUM ('partial', 'final');

ALTER TABLE "subcontract_payments" ALTER COLUMN "type" DROP DEFAULT;

ALTER TABLE "subcontract_payments"
  ALTER COLUMN "type" TYPE "SubcontractPaymentType"
  USING (
    CASE ("type"::text)
      WHEN 'ADVANCE' THEN 'partial'::"SubcontractPaymentType"
      WHEN 'PROGRESS' THEN 'partial'::"SubcontractPaymentType"
      WHEN 'FINAL' THEN 'final'::"SubcontractPaymentType"
      WHEN 'anticipo' THEN 'partial'::"SubcontractPaymentType"
      WHEN 'avance' THEN 'partial'::"SubcontractPaymentType"
      WHEN 'finiquito' THEN 'final'::"SubcontractPaymentType"
      WHEN 'partial' THEN 'partial'::"SubcontractPaymentType"
      WHEN 'final' THEN 'final'::"SubcontractPaymentType"
      ELSE 'partial'::"SubcontractPaymentType"
    END
  );

DROP TYPE "SubcontractPaymentType_old";
