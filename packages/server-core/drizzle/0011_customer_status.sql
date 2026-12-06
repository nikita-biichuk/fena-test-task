ALTER TABLE "customers" ADD COLUMN "status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "suspended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "suspension_reason" text;--> statement-breakpoint
CREATE INDEX "customers_status_created_idx" ON "customers" USING btree ("status","created_at","id");--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_status_check" CHECK ("customers"."status" in ('active', 'suspended', 'deleted'));--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_suspension_check" CHECK (("customers"."status" = 'suspended') = ("customers"."suspended_at" is not null) and ("customers"."suspended_at" is null) = ("customers"."suspension_reason" is null));