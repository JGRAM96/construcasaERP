-- Idempotencia de webhooks Stripe (reintentos seguros)
CREATE TABLE "stripe_webhook_events" (
    "id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stripe_webhook_events_pkey" PRIMARY KEY ("id")
);

-- Marca manual / operaciones cuando price_id no mapea a plan
ALTER TABLE "organizations" ADD COLUMN "billing_pending_review" BOOLEAN NOT NULL DEFAULT false;
