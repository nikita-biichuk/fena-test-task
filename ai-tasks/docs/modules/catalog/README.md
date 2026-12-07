# Catalog module

`modules/catalog/`. Products, prices, stock. Table: `products`.

## The product

- Prices per currency in minor units (a product may have a GBP price, an EUR price, or both; a missing price makes it unavailable in that region).
- `in_stock` and `allow_selling_when_out_of_stock`.
- `category` (nullable, used by category coupons), `icon` (nullable text, validated on write against `PRODUCT_ICON_KEYS` in shared; reads return what is stored, so the icon list changes without a migration).
- Names are unique ignoring case (unique index on `lower(name)`); a clash is 409 `PRODUCT_NAME_TAKEN`.

## Availability rules (`domain/availability.ts`)

| Function | Rule |
| --- | --- |
| `stockStatusOf` | `in_stock`, `low_stock` (5 or fewer), `out_of_stock`, or `backorder` when out of stock but selling is allowed |
| `hasStockFor(product, qty)` | Selling allowed when out of stock, or `in_stock >= qty` |
| `unavailableReasonOf` | `no_price` first (no price in this currency), then `out_of_stock` |

## Services and routes

| Piece | Does |
| --- | --- |
| `GET /api/products` (`catalog.controller.ts`, `product-listing.service.ts`) | The shop list for a country and currency; not paged on purpose (small catalog) |
| `CatalogService.lockForOrder` | Locks products `FOR UPDATE` in ascending ID order for placement; also used by expiry and refunds to give stock back |
| `CatalogService.createByAdmin`, `updateByAdmin` | Admin writes, audited with before and after (`product.created` holds every field) |
| `lockByIds` | The same lock for an absolute stock edit by an admin |

`CatalogHttpModule` (loaded by the API only) keeps the HTTP list apart, so `CatalogModule` needs no Redis or auth and can be loaded alone in tests.

## Stock lifecycle

Reserved (decremented) when an order is placed; given back on expiry and on a completed refund (once). Placement snapshots `icon` and `category` onto `order_lines`.

## Rules

- Always lock products in ascending ID order (see [../../architecture/concurrency.md](../../architecture/concurrency.md)).
- Prices shown in the shop are informational; the server re-prices at quote and placement.
