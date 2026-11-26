-- Trial por organización. Organizaciones ya existentes: sin trial (solo nuevas vía API reciben 14 días).

ALTER TABLE "organizations" ADD COLUMN "is_trial" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "organizations" ADD COLUMN "trial_ends_at" TIMESTAMP(6);

UPDATE "organizations" SET "is_trial" = false, "trial_ends_at" = NULL;
