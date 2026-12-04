CREATE TABLE "refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"status" text DEFAULT 'requested' NOT NULL,
	"rejection_reason" text,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"simulated_outcome" text,
	"failure_reason" text,
	"provider_reference" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"processing_started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refunds_status_check" CHECK ("refunds"."status" in ('requested', 'approved', 'rejected', 'processing', 'refunded', 'refund_failed')),
	CONSTRAINT "refunds_currency_check" CHECK ("refunds"."currency" in ('GBP', 'EUR')),
	CONSTRAINT "refunds_amount_check" CHECK ("refunds"."amount_minor" >= 0),
	CONSTRAINT "refunds_attempts_check" CHECK ("refunds"."attempts" >= 0),
	CONSTRAINT "refunds_rejection_check" CHECK (("refunds"."status" = 'rejected') = ("refunds"."rejection_reason" is not null)),
	CONSTRAINT "refunds_outcome_check" CHECK (("refunds"."status" in ('processing', 'refunded', 'refund_failed')) = ("refunds"."simulated_outcome" is not null) and ("refunds"."simulated_outcome" is null or "refunds"."simulated_outcome" in ('success', 'failure'))),
	CONSTRAINT "refunds_failure_check" CHECK (("refunds"."status" = 'refund_failed') = ("refunds"."failure_reason" is not null) and ("refunds"."failure_reason" is null or "refunds"."failure_reason" in ('provider_unavailable', 'insufficient_balance', 'processing_error'))),
	CONSTRAINT "refunds_completed_check" CHECK (("refunds"."status" = 'refunded') = ("refunds"."completed_at" is not null) and ("refunds"."status" = 'refunded') = ("refunds"."provider_reference" is not null)),
	CONSTRAINT "refunds_decided_check" CHECK (("refunds"."status" = 'requested') = ("refunds"."decided_at" is null))
);
--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT "orders_status_check";--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
-- Orders paid before this migration: the time of their succeeded payment attempt (the order's last update if none is found).
UPDATE "orders" SET "paid_at" = coalesce((SELECT min("payment_attempts"."created_at") FROM "payment_attempts" WHERE "payment_attempts"."order_id" = "orders"."id" AND "payment_attempts"."outcome" = 'succeeded'), "orders"."updated_at") WHERE "orders"."payment_status" = 'paid';--> statement-breakpoint
CREATE UNIQUE INDEX "refunds_one_open_per_order_idx" ON "refunds" USING btree ("order_id") WHERE "refunds"."status" <> 'rejected';--> statement-breakpoint
CREATE INDEX "refunds_customer_created_idx" ON "refunds" USING btree ("customer_id","created_at");--> statement-breakpoint
CREATE INDEX "refunds_status_created_idx" ON "refunds" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "refunds_processing_idx" ON "refunds" USING btree ("processing_started_at") WHERE "refunds"."status" = 'processing';--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_paid_at_check" CHECK (("orders"."payment_status" in ('paid', 'refunded')) = ("orders"."paid_at" is not null));--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_status_check" CHECK ("orders"."payment_status" in ('pending', 'paid', 'expired', 'refunded'));