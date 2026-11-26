-- AlterTable: Stripe billing (planType permanece como fuente de verdad en aplicación)
ALTER TABLE "organizations" ADD COLUMN "stripe_customer_id" TEXT,
ADD COLUMN "stripe_subscription_id" TEXT,
ADD COLUMN "stripe_price_id" TEXT,
ADD COLUMN "subscription_status" TEXT,
ADD COLUMN "current_period_end" TIMESTAMP(6);
