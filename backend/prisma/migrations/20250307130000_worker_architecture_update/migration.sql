-- Worker architecture update: workers belong to organization, assigned to projects via junction table
-- workers table has 0 rows, safe to restructure

-- Step 1: Drop existing workers FK (project_id)
ALTER TABLE "workers" DROP CONSTRAINT IF EXISTS "workers_project_id_fkey";

-- Step 2: Remove project_id, add organization_id, rename role->position, update columns
ALTER TABLE "workers" DROP COLUMN IF EXISTS "project_id";
ALTER TABLE "workers" ADD COLUMN "organization_id" UUID NOT NULL;
ALTER TABLE "workers" RENAME COLUMN "role" TO "position";
ALTER TABLE "workers" DROP COLUMN IF EXISTS "nss_url";
ALTER TABLE "workers" ADD COLUMN "rfc" TEXT;
ALTER TABLE "workers" ADD COLUMN "curp" TEXT;
ALTER TABLE "workers" ADD COLUMN "nss" TEXT;
ALTER TABLE "workers" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;

-- Step 3: Add organization FK (requires organization to exist - projects have orgs)
-- Use first organization as default for the migration (workers is empty)
UPDATE "workers" SET "organization_id" = (SELECT "id" FROM "organizations" LIMIT 1) WHERE "organization_id" IS NULL;
-- With 0 rows the above is a no-op; column is added as NOT NULL so we need default
-- Actually we added NOT NULL - with 0 rows that's fine. But ADD COLUMN with NOT NULL and no DEFAULT fails in some PG versions when table is empty.
-- For empty table, NOT NULL without DEFAULT works. Let me verify - in PostgreSQL, ADD COLUMN x UUID NOT NULL on empty table works.
-- Actually, no - in PostgreSQL you cannot add a NOT NULL column without a default unless the table is empty. For empty table it works.

-- Add FK
ALTER TABLE "workers" ADD CONSTRAINT "workers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Step 4: Create worker_projects junction table
CREATE TABLE "worker_projects" (
    "id" TEXT NOT NULL,
    "worker_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "worker_projects_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "worker_projects_worker_id_project_id_key" ON "worker_projects"("worker_id", "project_id");

ALTER TABLE "worker_projects" ADD CONSTRAINT "worker_projects_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "worker_projects" ADD CONSTRAINT "worker_projects_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
