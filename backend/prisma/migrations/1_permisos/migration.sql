-- Recurso nuevo `worker_documents`: INE, NSS, constancia fiscal, contratos firmados, CURP y sueldo.
-- Solo el administrador. Mismos valores que src/scripts/seedRolePermissions.ts.
INSERT INTO "role_permissions" ("id", "role", "resource", "can_view", "can_create", "can_edit", "can_delete", "can_approve")
VALUES
  (gen_random_uuid(), 'admin', 'worker_documents', true, true, true, true, true),
  (gen_random_uuid(), 'residente', 'worker_documents', false, false, false, false, false),
  (gen_random_uuid(), 'compras', 'worker_documents', false, false, false, false, false)
ON CONFLICT ("role", "resource") WHERE "organization_id" IS NULL DO NOTHING;
