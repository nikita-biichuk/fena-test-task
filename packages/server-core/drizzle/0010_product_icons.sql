-- The case insensitive index below also covers exact names, so the exact `unique` on `name` goes.
ALTER TABLE "products" DROP CONSTRAINT "products_name_unique";--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "icon" text;--> statement-breakpoint
ALTER TABLE "order_lines" ADD COLUMN "icon" text;--> statement-breakpoint
-- Names become unique ignoring case. Admin edits compared names exactly, so rows can clash now: the
-- oldest keeps its name and the others get their ID prefix appended, so the index builds. The base
-- is cut so the new name stays within the 120 characters a write allows.
UPDATE "products" SET "name" = left("name", 109) || ' (' || left("id"::text, 8) || ')', "updated_at" = now()
WHERE "id" IN (
  SELECT "id" FROM (
    SELECT "id", row_number() OVER (PARTITION BY lower("name") ORDER BY "created_at", "id") AS "rank"
    FROM "products"
  ) AS "ranked" WHERE "rank" > 1
);--> statement-breakpoint
CREATE UNIQUE INDEX "products_name_lower_unique" ON "products" USING btree (lower("name"));
