DROP INDEX "payment_attempts_order_idx";--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "coupon_id" uuid;--> statement-breakpoint
UPDATE "orders" SET "coupon_id" = "coupon_redemptions"."coupon_id" FROM "coupon_redemptions" WHERE "coupon_redemptions"."order_id" = "orders"."id";--> statement-breakpoint
CREATE INDEX "order_lines_product_order_idx" ON "order_lines" USING btree ("product_id","order_id");--> statement-breakpoint
CREATE INDEX "orders_coupon_created_idx" ON "orders" USING btree ("coupon_id","created_at","id") WHERE "orders"."coupon_id" is not null;--> statement-breakpoint
CREATE INDEX "refunds_order_created_idx" ON "refunds" USING btree ("order_id","created_at","id");--> statement-breakpoint
CREATE INDEX "payment_attempts_order_idx" ON "payment_attempts" USING btree ("order_id","created_at","id");
