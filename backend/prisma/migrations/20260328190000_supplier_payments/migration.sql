-- Pagos a proveedores por orden de compra (material_orders). Sin alterar tablas existentes.
-- organization: CASCADE si se elimina la org.
-- purchase_order / supplier: RESTRICT para no borrar pedido o proveedor con pagos registrados.

CREATE TABLE "supplier_payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "purchase_order_id" TEXT NOT NULL,
    "supplier_id" UUID NOT NULL,
    "amount" DECIMAL(15, 2) NOT NULL,
    "concept" TEXT,
    "payment_date" TIMESTAMPTZ(6) NOT NULL,
    "receipt_url" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supplier_payments_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "supplier_payments"
  ADD CONSTRAINT "supplier_payments_organization_fk"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "supplier_payments"
  ADD CONSTRAINT "supplier_payments_purchase_order_fk"
  FOREIGN KEY ("purchase_order_id") REFERENCES "material_orders"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "supplier_payments"
  ADD CONSTRAINT "supplier_payments_supplier_fk"
  FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "supplier_payments_organization_id_idx" ON "supplier_payments" ("organization_id");
CREATE INDEX "supplier_payments_purchase_order_id_idx" ON "supplier_payments" ("purchase_order_id");
CREATE INDEX "supplier_payments_supplier_id_idx" ON "supplier_payments" ("supplier_id");
CREATE INDEX "supplier_payments_payment_date_idx" ON "supplier_payments" ("payment_date");
