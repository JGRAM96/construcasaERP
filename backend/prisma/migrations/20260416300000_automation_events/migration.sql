-- CreateTable
CREATE TABLE "automation_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "type" VARCHAR(32) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automation_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "automation_events_organization_id_created_at_idx" ON "automation_events"("organization_id", "created_at");
CREATE INDEX "automation_events_type_idx" ON "automation_events"("type");

ALTER TABLE "automation_events" ADD CONSTRAINT "automation_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
