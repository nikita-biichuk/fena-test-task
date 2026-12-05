DROP INDEX "audit_logs_target_idx";--> statement-breakpoint
DROP INDEX "audit_logs_category_idx";--> statement-breakpoint
DROP INDEX "audit_logs_actor_idx";--> statement-breakpoint
DROP INDEX "orders_customer_created_idx";--> statement-breakpoint
DROP INDEX "payment_attempts_customer_idx";--> statement-breakpoint
DROP INDEX "refunds_customer_created_idx";--> statement-breakpoint
DROP INDEX "refunds_status_created_idx";--> statement-breakpoint
CREATE INDEX "products_name_idx" ON "products" USING btree (lower("name"),"id");--> statement-breakpoint
CREATE INDEX "products_stock_idx" ON "products" USING btree ("in_stock","id");--> statement-breakpoint
CREATE INDEX "products_category_idx" ON "products" USING btree ("category","id");--> statement-breakpoint
CREATE INDEX "products_updated_idx" ON "products" USING btree ("updated_at","id");--> statement-breakpoint
CREATE INDEX "coupon_redemptions_coupon_created_idx" ON "coupon_redemptions" USING btree ("coupon_id","created_at","id");--> statement-breakpoint
CREATE INDEX "coupons_code_idx" ON "coupons" USING btree ("code","id");--> statement-breakpoint
CREATE INDEX "coupons_created_idx" ON "coupons" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "coupons_discount_idx" ON "coupons" USING btree ("discount_percentage","id");--> statement-breakpoint
CREATE INDEX "coupons_expires_idx" ON "coupons" USING btree (coalesce("expires_at", 'infinity'::timestamptz),"id");--> statement-breakpoint
CREATE INDEX "customers_name_idx" ON "customers" USING btree (lower("name"),"id");--> statement-breakpoint
CREATE INDEX "customers_email_idx" ON "customers" USING btree ("email","id");--> statement-breakpoint
CREATE INDEX "customers_created_idx" ON "customers" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "customers_completed_idx" ON "customers" USING btree ("completed_orders_count","id");--> statement-breakpoint
CREATE INDEX "customers_abandoned_idx" ON "customers" USING btree ("abandoned_orders_count","id");--> statement-breakpoint
CREATE INDEX "email_outbox_failed_failed_at_idx" ON "email_outbox" USING btree ("failed_at","id") WHERE "email_outbox"."status" = 'failed';--> statement-breakpoint
CREATE INDEX "email_outbox_failed_created_idx" ON "email_outbox" USING btree ("created_at","id") WHERE "email_outbox"."status" = 'failed';--> statement-breakpoint
CREATE INDEX "email_outbox_failed_attempts_idx" ON "email_outbox" USING btree ("attempts","id") WHERE "email_outbox"."status" = 'failed';--> statement-breakpoint
CREATE INDEX "orders_total_idx" ON "orders" USING btree ("total_minor","id");--> statement-breakpoint
CREATE INDEX "orders_status_idx" ON "orders" USING btree ("payment_status","id");--> statement-breakpoint
CREATE INDEX "orders_currency_idx" ON "orders" USING btree ("currency","id");--> statement-breakpoint
CREATE INDEX "orders_status_created_idx" ON "orders" USING btree ("payment_status","created_at","id");--> statement-breakpoint
CREATE INDEX "payment_attempts_created_idx" ON "payment_attempts" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "payment_attempts_amount_idx" ON "payment_attempts" USING btree ("amount_minor","id");--> statement-breakpoint
CREATE INDEX "payment_attempts_outcome_idx" ON "payment_attempts" USING btree ("outcome","id");--> statement-breakpoint
CREATE INDEX "refunds_created_idx" ON "refunds" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "refunds_open_created_idx" ON "refunds" USING btree ("created_at","id") WHERE "refunds"."status" in ('requested', 'approved', 'processing', 'refund_failed');--> statement-breakpoint
CREATE INDEX "audit_logs_target_idx" ON "audit_logs" USING btree ("target_type","target_id","occurred_at","id");--> statement-breakpoint
CREATE INDEX "audit_logs_category_idx" ON "audit_logs" USING btree ("category","occurred_at","id");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_idx" ON "audit_logs" USING btree ("actor_type","actor_id","occurred_at","id");--> statement-breakpoint
CREATE INDEX "orders_customer_created_idx" ON "orders" USING btree ("customer_id","created_at","id");--> statement-breakpoint
CREATE INDEX "payment_attempts_customer_idx" ON "payment_attempts" USING btree ("customer_id","created_at","id");--> statement-breakpoint
CREATE INDEX "refunds_customer_created_idx" ON "refunds" USING btree ("customer_id","created_at","id");--> statement-breakpoint
CREATE INDEX "refunds_status_created_idx" ON "refunds" USING btree ("status","created_at","id");