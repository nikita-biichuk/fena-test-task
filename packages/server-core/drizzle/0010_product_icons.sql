ALTER TABLE "products" ADD COLUMN "icon" text;--> statement-breakpoint
ALTER TABLE "order_lines" ADD COLUMN "icon" text;--> statement-breakpoint
-- Names become unique ignoring case. Rows that already clash (only possible by hand, the app never
-- allowed it) keep the oldest name and the others get their ID prefix appended, so the index builds.
UPDATE "products" SET "name" = "name" || ' (' || left("id"::text, 8) || ')'
WHERE "id" IN (
  SELECT "id" FROM (
    SELECT "id", row_number() OVER (PARTITION BY lower("name") ORDER BY "created_at", "id") AS "rank"
    FROM "products"
  ) AS "ranked" WHERE "rank" > 1
);--> statement-breakpoint
CREATE UNIQUE INDEX "products_name_lower_unique" ON "products" USING btree (lower("name"));
