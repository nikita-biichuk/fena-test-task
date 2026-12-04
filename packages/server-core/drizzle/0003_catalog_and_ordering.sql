CREATE TABLE "coupon_redemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"coupon_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"status" text DEFAULT 'reserved' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coupon_redemptions_order_id_unique" UNIQUE("order_id"),
	CONSTRAINT "coupon_redemptions_status_check" CHECK ("coupon_redemptions"."status" in ('reserved', 'consumed', 'released'))
);
--> statement-breakpoint
CREATE TABLE "coupons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"discount_percentage" integer NOT NULL,
	"category" text,
	"expires_at" timestamp with time zone,
	"max_redemptions" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coupons_code_unique" UNIQUE("code"),
	CONSTRAINT "coupons_code_upper_check" CHECK ("coupons"."code" = upper("coupons"."code")),
	CONSTRAINT "coupons_discount_check" CHECK ("coupons"."discount_percentage" >= 1 and "coupons"."discount_percentage" <= 100),
	CONSTRAINT "coupons_category_check" CHECK ("coupons"."category" is null or "coupons"."category" in ('furniture', 'electronics')),
	CONSTRAINT "coupons_max_redemptions_check" CHECK ("coupons"."max_redemptions" is null or "coupons"."max_redemptions" > 0)
);
--> statement-breakpoint
CREATE TABLE "customer_coupons" (
	"coupon_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_coupons_coupon_id_customer_id_pk" PRIMARY KEY("coupon_id","customer_id")
);
--> statement-breakpoint
CREATE TABLE "order_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"product_id" uuid NOT NULL,
	"product_name" text NOT NULL,
	"category" text,
	"unit_price_minor" bigint NOT NULL,
	"quantity" integer NOT NULL,
	"subtotal_minor" bigint NOT NULL,
	"discount_minor" bigint NOT NULL,
	"net_minor" bigint NOT NULL,
	"vat_minor" bigint NOT NULL,
	"total_minor" bigint NOT NULL,
	CONSTRAINT "order_lines_order_product_unique" UNIQUE("order_id","product_id"),
	CONSTRAINT "order_lines_quantity_check" CHECK ("order_lines"."quantity" >= 1),
	CONSTRAINT "order_lines_category_check" CHECK ("order_lines"."category" is null or "order_lines"."category" in ('furniture', 'electronics')),
	CONSTRAINT "order_lines_amounts_check" CHECK ("order_lines"."unit_price_minor" >= 0 and "order_lines"."subtotal_minor" = "order_lines"."unit_price_minor" * "order_lines"."quantity" and "order_lines"."discount_minor" >= 0 and "order_lines"."discount_minor" <= "order_lines"."subtotal_minor" and "order_lines"."net_minor" = "order_lines"."subtotal_minor" - "order_lines"."discount_minor" and "order_lines"."vat_minor" >= 0 and "order_lines"."total_minor" = "order_lines"."net_minor" + "order_lines"."vat_minor")
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"customer_email" text NOT NULL,
	"currency" text NOT NULL,
	"delivery_country" text NOT NULL,
	"vat_rate_percent" numeric(5, 2) NOT NULL,
	"coupon_code" text,
	"coupon_discount_percentage" integer,
	"coupon_category" text,
	"subtotal_minor" bigint NOT NULL,
	"discount_minor" bigint NOT NULL,
	"net_minor" bigint NOT NULL,
	"vat_minor" bigint NOT NULL,
	"total_minor" bigint NOT NULL,
	"payment_status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"access_token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_access_token_hash_unique" UNIQUE("access_token_hash"),
	CONSTRAINT "orders_currency_check" CHECK ("orders"."currency" in ('GBP', 'EUR')),
	CONSTRAINT "orders_country_check" CHECK ("orders"."delivery_country" in ('GB', 'IE')),
	CONSTRAINT "orders_status_check" CHECK ("orders"."payment_status" in ('pending', 'paid', 'expired')),
	CONSTRAINT "orders_vat_rate_check" CHECK ("orders"."vat_rate_percent" >= 0 and "orders"."vat_rate_percent" <= 100),
	CONSTRAINT "orders_coupon_check" CHECK (("orders"."coupon_code" is null) = ("orders"."coupon_discount_percentage" is null)),
	CONSTRAINT "orders_coupon_category_check" CHECK ("orders"."coupon_category" is null or "orders"."coupon_category" in ('furniture', 'electronics')),
	CONSTRAINT "orders_amounts_check" CHECK ("orders"."subtotal_minor" >= 0 and "orders"."discount_minor" >= 0 and "orders"."discount_minor" <= "orders"."subtotal_minor" and "orders"."net_minor" = "orders"."subtotal_minor" - "orders"."discount_minor" and "orders"."vat_minor" >= 0 and "orders"."total_minor" = "orders"."net_minor" + "orders"."vat_minor")
);
--> statement-breakpoint
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_coupon_id_coupons_id_fk" FOREIGN KEY ("coupon_id") REFERENCES "public"."coupons"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_coupons" ADD CONSTRAINT "customer_coupons_coupon_id_coupons_id_fk" FOREIGN KEY ("coupon_id") REFERENCES "public"."coupons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "coupon_redemptions_coupon_status_idx" ON "coupon_redemptions" USING btree ("coupon_id","status");--> statement-breakpoint
CREATE INDEX "customer_coupons_customer_idx" ON "customer_coupons" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "orders_customer_created_idx" ON "orders" USING btree ("customer_id","created_at");