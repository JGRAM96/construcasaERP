-- SaaS: planes por organización (BASIC / PRO / ENTERPRISE), migración desde FREE / PLUS / PREMIUM

CREATE TYPE "OrganizationPlanType" AS ENUM ('BASIC', 'PRO', 'ENTERPRISE');

UPDATE "organizations"
SET "plan_type" = 'BASIC'
WHERE "plan_type" IS NULL
   OR UPPER(TRIM("plan_type"::text)) IN ('FREE', 'BASIC');

UPDATE "organizations"
SET "plan_type" = 'PRO'
WHERE UPPER(TRIM("plan_type"::text)) IN ('PLUS', 'PRO');

UPDATE "organizations"
SET "plan_type" = 'ENTERPRISE'
WHERE UPPER(TRIM("plan_type"::text)) IN ('PREMIUM', 'ENTERPRISE');

ALTER TABLE "organizations"
  ALTER COLUMN "plan_type" DROP DEFAULT;

ALTER TABLE "organizations"
  ALTER COLUMN "plan_type" TYPE "OrganizationPlanType"
  USING (
    CASE UPPER(TRIM("plan_type"::text))
      WHEN 'BASIC' THEN 'BASIC'::"OrganizationPlanType"
      WHEN 'PRO' THEN 'PRO'::"OrganizationPlanType"
      WHEN 'ENTERPRISE' THEN 'ENTERPRISE'::"OrganizationPlanType"
      ELSE 'BASIC'::"OrganizationPlanType"
    END
  );

ALTER TABLE "organizations"
  ALTER COLUMN "plan_type" SET DEFAULT 'BASIC'::"OrganizationPlanType";

ALTER TABLE "organizations"
  ALTER COLUMN "plan_type" SET NOT NULL;
