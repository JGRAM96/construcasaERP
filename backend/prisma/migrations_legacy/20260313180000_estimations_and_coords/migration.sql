-- Add latitude and longitude to projects (for weather)
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION;
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION;

-- Create estimations table
CREATE TABLE IF NOT EXISTS "estimations" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "estimation_date" DATE NOT NULL,
    "pdf_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "estimations_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "estimations" ADD CONSTRAINT "estimations_project_id_fkey" 
  FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
