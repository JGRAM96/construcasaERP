-- Contratos: organization_id NOT NULL + marca legacy para filas sin tenant histórico recuperable.
-- IDs fijos (documentados en src/core/organizations/legacyContracts.constants.ts):
--   Usuario sistema: a0000000-0000-4000-8000-000000000002
--   Organización archivo: a0000000-0000-4000-8000-000000000001

-- 1) Columna de auditoría (antes del backfill)
ALTER TABLE "contracts" ADD COLUMN IF NOT EXISTS "legacy_unscoped" BOOLEAN NOT NULL DEFAULT false;

-- 2) Usuario interno (dueño técnico de la org archivo)
INSERT INTO "User" ("id", "email", "updatedAt")
SELECT 'a0000000-0000-4000-8000-000000000002', 'system.legacy-contracts@internal.tuvia', NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM "User" WHERE "id" = 'a0000000-0000-4000-8000-000000000002'
);

-- 3) Organización “archivo” para contratos sin proyecto/trabajador recuperable
INSERT INTO "organizations" (
  "id",
  "name",
  "owner_id",
  "plan_type",
  "is_trial",
  "trial_ends_at",
  "onboarding_completed",
  "billing_pending_review"
)
SELECT
  'a0000000-0000-4000-8000-000000000001'::uuid,
  'Sistema · Contratos legados (sin organización histórica)',
  'a0000000-0000-4000-8000-000000000002',
  'BASIC'::"OrganizationPlanType",
  false,
  NULL,
  true,
  false
WHERE NOT EXISTS (
  SELECT 1 FROM "organizations" WHERE "id" = 'a0000000-0000-4000-8000-000000000001'::uuid
);

-- 4) Recuperar organization_id desde proyecto
UPDATE "contracts" c
SET "organization_id" = p."organization_id"
FROM "projects" p
WHERE c."organization_id" IS NULL
  AND c."project_id" IS NOT NULL
  AND c."project_id" = p."id";

-- 5) Recuperar desde trabajador (solo filas aún sin org)
UPDATE "contracts" c
SET "organization_id" = w."organization_id"
FROM "workers" w
WHERE c."organization_id" IS NULL
  AND c."worker_id" IS NOT NULL
  AND c."worker_id" = w."id";

-- 6) Fallback: asignar org archivo + marcar legacy
UPDATE "contracts"
SET
  "organization_id" = 'a0000000-0000-4000-8000-000000000001'::uuid,
  "legacy_unscoped" = true
WHERE "organization_id" IS NULL;

-- 7) Comprobar que no quedan NULL
DO $$
DECLARE cnt integer;
BEGIN
  SELECT count(*)::integer INTO cnt FROM "contracts" WHERE "organization_id" IS NULL;
  IF cnt > 0 THEN
    RAISE EXCEPTION 'contracts.organization_id sigue NULL en % filas tras backfill', cnt;
  END IF;
END $$;

-- 8) FK: SET NULL incompatible con NOT NULL → RESTRICT
ALTER TABLE "contracts" DROP CONSTRAINT IF EXISTS "contracts_organization_id_fkey";

ALTER TABLE "contracts"
  ALTER COLUMN "organization_id" SET NOT NULL;

ALTER TABLE "contracts" ADD CONSTRAINT "contracts_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
