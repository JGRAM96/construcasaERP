-- Múltiples facturas por pedido: FK opcional a proveedor catálogo
ALTER TABLE "order_invoices" ADD COLUMN IF NOT EXISTS "supplier_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'order_invoices_supplier_id_fkey'
  ) THEN
    ALTER TABLE "order_invoices"
      ADD CONSTRAINT "order_invoices_supplier_id_fkey"
      FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "order_invoices_order_id_idx" ON "order_invoices"("order_id");
