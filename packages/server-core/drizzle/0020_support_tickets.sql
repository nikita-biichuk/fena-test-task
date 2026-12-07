CREATE TABLE "support_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"email" text NOT NULL,
	"customer_id" uuid,
	"order_id" uuid,
	"subject" text NOT NULL,
	"message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"anonymised_at" timestamp with time zone,
	CONSTRAINT "support_tickets_status_check" CHECK ("support_tickets"."status" in ('open', 'closed')),
	CONSTRAINT "support_tickets_closed_check" CHECK (("support_tickets"."status" = 'closed') = ("support_tickets"."closed_at" is not null)),
	CONSTRAINT "support_tickets_anonymised_check" CHECK ("support_tickets"."anonymised_at" is null or "support_tickets"."status" = 'closed'),
	CONSTRAINT "support_tickets_subject_check" CHECK (char_length("support_tickets"."subject") between 1 and 120),
	CONSTRAINT "support_tickets_message_check" CHECK (char_length("support_tickets"."message") between 1 and 2000)
);
--> statement-breakpoint
ALTER TABLE "audit_logs" DROP CONSTRAINT "audit_logs_category_check";--> statement-breakpoint
CREATE INDEX "support_tickets_status_created_idx" ON "support_tickets" USING btree ("status","created_at","id");--> statement-breakpoint
CREATE INDEX "support_tickets_created_idx" ON "support_tickets" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "support_tickets_customer_idx" ON "support_tickets" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "support_tickets_email_idx" ON "support_tickets" USING btree ("email");--> statement-breakpoint
CREATE INDEX "support_tickets_retention_idx" ON "support_tickets" USING btree ("closed_at") WHERE "support_tickets"."status" = 'closed' and "support_tickets"."anonymised_at" is null;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_category_check" CHECK ("audit_logs"."category" in ('auth', 'order', 'payment', 'refund', 'coupon', 'notification', 'customer', 'product', 'ticket', 'system'));