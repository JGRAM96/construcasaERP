-- AlterTable: metadata opcional en eventos (p. ej. pago fallido)
ALTER TABLE "stripe_webhook_events" ADD COLUMN "customer_id" TEXT;
ALTER TABLE "stripe_webhook_events" ADD COLUMN "subscription_id" TEXT;
