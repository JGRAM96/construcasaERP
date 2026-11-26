-- CreateTable
CREATE TABLE "worker_audit_logs" (
    "id" TEXT NOT NULL,
    "worker_id" TEXT NOT NULL,
    "changed_fields" JSONB NOT NULL,
    "old_value" JSONB,
    "new_value" JSONB,
    "changed_by" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "worker_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "worker_audit_logs_worker_id_idx" ON "worker_audit_logs"("worker_id");
CREATE INDEX "worker_audit_logs_changed_by_idx" ON "worker_audit_logs"("changed_by");
CREATE INDEX "worker_audit_logs_created_at_idx" ON "worker_audit_logs"("created_at");

ALTER TABLE "worker_audit_logs" ADD CONSTRAINT "worker_audit_logs_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
