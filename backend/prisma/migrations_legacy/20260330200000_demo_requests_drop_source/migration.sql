-- Align demo_requests with API: no `source` column
ALTER TABLE "demo_requests" DROP COLUMN IF EXISTS "source";
