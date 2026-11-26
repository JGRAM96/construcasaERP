-- Optional link from material purchase to supplier (for informes y vista proveedores).
ALTER TABLE "material_purchases" ADD COLUMN "supplier_id" TEXT;

CREATE INDEX "material_purchases_supplier_id_idx" ON "material_purchases"("supplier_id");

ALTER TABLE "material_purchases" ADD CONSTRAINT "material_purchases_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
