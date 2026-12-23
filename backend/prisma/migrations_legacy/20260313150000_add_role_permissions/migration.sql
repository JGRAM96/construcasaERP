-- CreateTable
CREATE TABLE "role_permissions" (
    "id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "can_view" BOOLEAN NOT NULL DEFAULT false,
    "can_create" BOOLEAN NOT NULL DEFAULT false,
    "can_edit" BOOLEAN NOT NULL DEFAULT false,
    "can_delete" BOOLEAN NOT NULL DEFAULT false,
    "can_approve" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_role_resource_key" ON "role_permissions"("role", "resource");

-- Seed default permissions: admin=all, residente=workers+attendance+orders+projects, compras=orders+reports
INSERT INTO "role_permissions" ("id", "role", "resource", "can_view", "can_create", "can_edit", "can_delete", "can_approve")
VALUES
  (gen_random_uuid(), 'admin', 'workers', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'payroll', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'attendance', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'orders', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'projects', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'reports', true, true, true, true, true),
  (gen_random_uuid(), 'admin', 'contracts', true, true, true, true, true),
  (gen_random_uuid(), 'residente', 'workers', true, true, true, false, false),
  (gen_random_uuid(), 'residente', 'payroll', false, false, false, false, false),
  (gen_random_uuid(), 'residente', 'attendance', true, true, true, false, false),
  (gen_random_uuid(), 'residente', 'orders', true, true, false, false, false),
  (gen_random_uuid(), 'residente', 'projects', true, false, false, false, false),
  (gen_random_uuid(), 'residente', 'reports', true, false, false, false, false),
  (gen_random_uuid(), 'residente', 'contracts', true, true, false, false, false),
  (gen_random_uuid(), 'compras', 'workers', false, false, false, false, false),
  (gen_random_uuid(), 'compras', 'payroll', false, false, false, false, false),
  (gen_random_uuid(), 'compras', 'attendance', false, false, false, false, false),
  (gen_random_uuid(), 'compras', 'orders', true, false, false, false, true),
  (gen_random_uuid(), 'compras', 'projects', true, false, false, false, false),
  (gen_random_uuid(), 'compras', 'reports', true, false, false, false, false),
  (gen_random_uuid(), 'compras', 'contracts', true, false, false, false, false);
