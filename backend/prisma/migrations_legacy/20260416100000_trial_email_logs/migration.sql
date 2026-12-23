-- Deduplicación de emails de trial (día 0,1,3,5,7,10,12,14)
CREATE TABLE "trial_email_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "day_sent" INTEGER NOT NULL,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "trial_email_logs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "trial_email_logs_organization_id_day_sent_key" ON "trial_email_logs"("organization_id", "day_sent");
CREATE INDEX "trial_email_logs_organization_id_idx" ON "trial_email_logs"("organization_id");
ALTER TABLE "trial_email_logs" ADD CONSTRAINT "trial_email_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
