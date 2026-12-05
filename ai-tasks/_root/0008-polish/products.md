# 0008 part 3. Create product and icons

**Parent**: [spec.md](spec.md)

## Acceptance criteria

- **AC-10**: an admin can create a product from the products page (`POST /api/admin/products`): name, short description, category, GBP and EUR prices (each optional, at least one), stock, `allowSellingWhenOutOfStock` and an icon. Names are unique ignoring case ("Mug" and "mug" clash, enforced by a unique index on `lower(name)`); a clash is 409 with the name field's error. No `Idempotency-Key`: a double submit gets the 409. Creation is audited with the after values in the same transaction, like every admin write. (`test`)
- **AC-11**: the icon is chosen in a picker (a searchable grid of about 30 curated Lucide icons, keyboard usable, built from shadcn parts) in both the create and the edit dialog. (`test` + `verify`)
  - The curated keys are one list in `packages/shared`. The zod enum of that list validates writes only; reads accept any string.
  - `products.icon` is a nullable `text` column with no CHECK, added by a new migration, so the list can change without a migration.
  - `order_lines` get a nullable `icon` snapshot, set when the order is placed (like the category snapshot), so order views never read the catalog.
  - The shop, cart, checkout, order and admin views show the icon; a product or line without one, or with a key no longer in the list, shows its category icon as today.
  - The seed gives every seeded product an icon.
  - The picker and the icon view live in `entities/product` (the shop and the admin both use them); the create dialog lives in `pages/admin/products` (FSD 2.1).

## Left to the builder

The curated icon list, the picker's layout and search, and the dialog layout in the current admin style.
