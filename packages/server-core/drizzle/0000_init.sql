CREATE TABLE "audit_logs" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"occurred_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"category" text NOT NULL,
	"action" text NOT NULL,
	"outcome" text NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" text,
	"target_type" text,
	"target_id" text,
	"request_id" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "audit_logs_category_check" CHECK ("audit_logs"."category" in ('auth', 'order', 'payment', 'refund', 'coupon', 'notification', 'customer', 'product', 'system')),
	CONSTRAINT "audit_logs_outcome_check" CHECK ("audit_logs"."outcome" in ('success', 'failure')),
	CONSTRAINT "audit_logs_actor_type_check" CHECK ("audit_logs"."actor_type" in ('customer', 'admin', 'system', 'anonymous')),
	CONSTRAINT "audit_logs_target_pair_check" CHECK (("audit_logs"."target_type" is null) = ("audit_logs"."target_id" is null))
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"short_description" text NOT NULL,
	"in_stock" integer NOT NULL,
	"allow_selling_when_out_of_stock" boolean DEFAULT false NOT NULL,
	"category" text,
	"price_gbp_minor" integer,
	"price_eur_minor" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_name_unique" UNIQUE("name"),
	CONSTRAINT "products_category_check" CHECK ("products"."category" is null or "products"."category" in ('furniture', 'electronics')),
	CONSTRAINT "products_prices_check" CHECK (("products"."price_gbp_minor" is null or "products"."price_gbp_minor" >= 0) and ("products"."price_eur_minor" is null or "products"."price_eur_minor" >= 0))
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"delivery_country" text NOT NULL,
	"order_currency" text NOT NULL,
	"completed_orders_count" integer DEFAULT 0 NOT NULL,
	"abandoned_orders_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customers_email_unique" UNIQUE("email"),
	CONSTRAINT "customers_email_lower_check" CHECK ("customers"."email" = lower("customers"."email")),
	CONSTRAINT "customers_country_check" CHECK ("customers"."delivery_country" in ('GB', 'IE')),
	CONSTRAINT "customers_currency_check" CHECK ("customers"."order_currency" in ('GBP', 'EUR')),
	CONSTRAINT "customers_counts_check" CHECK ("customers"."completed_orders_count" >= 0 and "customers"."abandoned_orders_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "email_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" text NOT NULL,
	"to_email" text NOT NULL,
	"variables" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"subject" text,
	"body_html" text,
	"body_text" text,
	"rendered_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"target_type" text,
	"target_id" text,
	"request_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"queued_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_outbox_status_check" CHECK ("email_outbox"."status" in ('pending', 'queued', 'sent', 'failed')),
	CONSTRAINT "email_outbox_target_pair_check" CHECK (("email_outbox"."target_type" is null) = ("email_outbox"."target_id" is null))
);
--> statement-breakpoint
CREATE TABLE "email_templates" (
	"type" text PRIMARY KEY NOT NULL,
	"subject" text NOT NULL,
	"body_markdown" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
CREATE INDEX "audit_logs_target_idx" ON "audit_logs" USING btree ("target_type","target_id","occurred_at");--> statement-breakpoint
CREATE INDEX "audit_logs_category_idx" ON "audit_logs" USING btree ("category","occurred_at");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_idx" ON "audit_logs" USING btree ("actor_type","actor_id","occurred_at");--> statement-breakpoint
CREATE INDEX "email_outbox_status_idx" ON "email_outbox" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "email_outbox_target_idx" ON "email_outbox" USING btree ("target_type","target_id");