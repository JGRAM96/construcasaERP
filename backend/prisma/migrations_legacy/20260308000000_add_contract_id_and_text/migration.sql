-- Add contract_id and contract_text columns (nullable first for backfill)
ALTER TABLE "contracts" ADD COLUMN "contract_id" TEXT;
ALTER TABLE "contracts" ADD COLUMN "contract_text" TEXT;

-- Backfill existing rows with generated values
DO $$
DECLARE
  r RECORD;
  i INT := 1;
BEGIN
  FOR r IN SELECT id FROM "contracts" WHERE contract_id IS NULL ORDER BY created_at
  LOOP
    UPDATE "contracts" SET 
      contract_id = 'CO-' || EXTRACT(YEAR FROM CURRENT_DATE)::TEXT || '-' || LPAD(i::TEXT, 4, '0'),
      contract_text = ''
    WHERE id = r.id;
    i := i + 1;
  END LOOP;
END $$;

-- Make columns required and add unique constraint
ALTER TABLE "contracts" ALTER COLUMN "contract_id" SET NOT NULL;
ALTER TABLE "contracts" ALTER COLUMN "contract_text" SET NOT NULL;
CREATE UNIQUE INDEX "contracts_contract_id_key" ON "contracts"("contract_id");
