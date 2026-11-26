-- CreateTable
CREATE TABLE "payroll_processing_metrics" (
    "id" TEXT NOT NULL,
    "payroll_id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "employees_count" INTEGER NOT NULL,
    "combined_time_ms" INTEGER NOT NULL,
    "background_time_ms" INTEGER NOT NULL,
    "total_time_ms" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payroll_processing_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payroll_processing_metrics_organization_id_idx" ON "payroll_processing_metrics"("organization_id");

-- CreateIndex
CREATE INDEX "payroll_processing_metrics_created_at_idx" ON "payroll_processing_metrics"("created_at");
