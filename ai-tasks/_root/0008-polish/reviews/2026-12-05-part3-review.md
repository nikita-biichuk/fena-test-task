# Review, feat/polish (part 3: 8931c6d, ae9a4e7), 2026-12-05

**Reviewed by**: claude-opus-5-5 (author on Sonnet)
**Scope**: 62 files (61 without the generated drizzle snapshot), branch `feat/polish` vs `f10a0e3` (part 3 only)
**Verdict**: Approve with nits

## Summary

Part 3 adds `POST /api/admin/products` (create with audit in the same transaction, 409 `PRODUCT_NAME_TAKEN` for exact and case-insensitive clashes), a nullable `products.icon` and an `order_lines.icon` snapshot, a curated 31-key list in `packages/shared` that validates writes only, `ProductIcon` with the category fallback everywhere a product or line is shown, and a Popover + ToggleGroup picker used by both dialogs. AC-10 and AC-11 are met and well tested. I ran lint (ESLint + Steiger), typecheck, the web and shared unit tests, and the new integration file, and all of them pass. I did not run `pnpm e2e`. No blockers and no majors. The main issues: D-26 overlooked that the re-runnable seed now crashes after one admin action, the migration comment's claim about where clashes come from is wrong, and the create dialog keeps showing a stale "name taken" error.

## Minor

### 🟡 Re-seeding crashes after an admin changes only the letter case of a seed product's name, `packages/server-core/src/modules/catalog/catalog.seed.ts:90`
**Problem**: The seed upserts with `ON CONFLICT (name)`, so only the exact `products_name_key` index is the arbiter. Suppose an admin renames "Oak Coffee Table" to "Oak coffee table". The edit allows that because the `lower(name)` entry is the row's own. The next `pnpm db:seed` then tries to insert "Oak Coffee Table": no exact conflict, so Postgres inserts, hits `products_name_lower_unique` and raises 23505. The seed dies partway through. `CatalogRepository.upsertByName` (`catalog.repository.ts:77`) has the same exposure. D-26 weighed only "one redundant index" as the cost of keeping the exact constraint and did not list this case.
**Why it matters**: `db:seed` is documented as re-runnable, and `db:reset` and `bootstrap` both run it. Before this change the same edit led to a duplicate product, not a crash.
**Suggested fix**: Either have the seed match on `lower(name)` (a raw `ON CONFLICT ((lower(name)))` upsert, or an `ON CONFLICT DO NOTHING` probe plus an update by `lower(name)`), or catch the violation in `seedProducts` and update the case-insensitive match instead. Then amend D-26.

**Status**: fixed (the seed and `upsertByName` insert with `ON CONFLICT DO NOTHING` and otherwise update by `lower(name)`, D-36; D-26 corrected; test added)

### 🟡 The migration's reason is wrong, and the rename leaves no trace, `packages/server-core/drizzle/0010_product_icons.sql:3-4`
**Problem**: The comment says clashing rows are "only possible by hand, the app never allowed it", and D-27 says "only able to clash by hand edits". In fact the spec 7 admin edit (`PATCH /api/admin/products/:id`) enforced only exact uniqueness, so an admin could legitimately rename a product to "mug" while "Mug" existed. The `UPDATE` itself is sound. It runs inside the migration transaction before the index, ranks by `(created_at, id)` so the result is deterministic, uses the same `lower()` as the index, and the original name can be recovered by stripping the ` (xxxxxxxx)` suffix. What is missing: it bumps neither `updated_at` nor the audit log. An admin-chosen name therefore changes with nothing in the audit log, and the product does not move up the "Updated" sort.
**Why it matters**: The comment misstates where clashing data comes from, which a later reader will trust. A silent change to admin-entered data also cuts against "every admin-visible change is audited".
**Suggested fix**: Reword the comment to "admin edits before this migration compared names exactly" (the reason, no history). Add `"updated_at" = now()` to the `UPDATE`. Optionally insert a `product.updated` audit row with a system actor for each renamed row, or at least record the decision in D-27. The renamed name can also exceed the 120-character write limit. That is harmless because the edit sends the name only when it changes, but it is worth one line in D-27.

**Status**: fixed (comment reworded, `updated_at` bumped, base truncated to 109 characters; no audit row from SQL, reasons in D-27)

### 🟡 A stale "name taken" error stays on the name field after the admin changes the name, `apps/web/src/pages/admin/products/ui/create-product-dialog.tsx:61-62`
**Problem**: `nameTaken` is derived from `create.error`, which stays set until the next `mutate` or until the dialog closes. After a 409, the admin types a new name, and the field still says "Another product already has this name." with `aria-invalid`.
**Why it matters**: The error is wrong for the value now in the field, and a screen reader user hears an invalid state on a valid entry (WCAG 3.3.1 expects the error to describe the current input).
**Suggested fix**: Call `create.reset()` when the name changes while `nameTaken` is true. Alternatively, store the rejected name and show the error only while `values.name.trim()` equals it.

**Status**: fixed (`create.reset()` when the name changes, D-38; test added)

### 🟡 The "no results" status message may not be announced, `apps/web/src/entities/product/ui/product-icon-picker.tsx:81`
**Problem**: The `<p role="status">` is mounted at the same moment as its text. Many screen reader and browser pairs announce a live region only when content changes inside a region that already exists.
**Why it matters**: AC-11 asks for a keyboard and screen reader usable picker. A blind user who types a query with no match hears nothing, and the grid silently disappears (WCAG 4.1.3).
**Suggested fix**: Keep an always-mounted `role="status"` (it can be `sr-only`) and change only its text: empty when there are results, the "No icon matches" text when there are none. Optionally also announce the match count.

**Status**: fixed (status region always mounted, only its text changes, D-38; test added)

### 🟡 Test gaps around the changed behaviour, `packages/server-core/test/integration/admin-product-create.int.test.ts`, `apps/web/src/app/routes/admin-product-create.test.tsx:117-127`
**Problem**: (1) The edit path changed behaviour: a PATCH to a case variant of another product's name is now 409. No test covers that, or a case-only rename of the product's own name, which must stay 200. The existing `admin-catalog.int.test.ts:599` checks only the exact name. (2) The keyboard test's title says "Enter picks one", but it picks with `fireEvent.click(second)`. (3) D-31 says an icon edit never makes a quote stale, but no test edits an icon between quote and place. This one is structurally safe, because `quoteFingerprint` takes only `productId`, `quantity` and `unitPriceMinor`.
**Why it matters**: The case-only self rename is exactly the boundary the new index touches, and a mistake there would block a harmless edit. A test name that overstates what it checks hides the gap.
**Suggested fix**: Add two PATCH cases (another product's name in other case gives 409, own name in other case gives 200). Press Enter (`keyDown` Enter, or `userEvent.keyboard('{Enter}')`) in the keyboard test, or rename the test. Optionally add a quote, then icon edit, then place assertion.

**Status**: fixed (PATCH 409 for a case variant of another name, 200 for the product's own case change, Enter pressed in the keyboard test, D-39; the optional quote, icon edit, place assertion skipped because `quoteFingerprint` takes only product, quantity and price)

## Nits
- ⚪ `packages/server-core/src/modules/catalog/catalog.service.ts:146`: AC-10 reads "409 with the name field's error". The problem body carries only `code`, and the web maps the code to the name field. That satisfies the UI side, but an `errors: [{ path: 'name', ... }]` entry would make the API self-describing, like the 400s. **Status**: fixed (`errors: [{ path: 'name', ... }]`, D-37)
- ⚪ `apps/web/src/entities/product/ui/product-icon-picker.tsx:89`: activating the icon that is already selected emits `''`, which is ignored, so nothing happens and the popover stays open. Closing it, which is what a user expects, would be friendlier. **Status**: fixed (closes the popover, D-38)
- ⚪ `packages/server-core/src/modules/catalog/catalog.mapper.ts:11`: `ProductInput.icon` is `string | null`, so a typo in `SEED_PRODUCTS` falls back to the category icon without any error. `satisfies` against `ProductIconKey | null` in the seed list would catch it while still letting tests store a retired key. **Status**: fixed (`SeedProduct` types the seed icons as `ProductIconKey | null`, D-38)

## Strengths
- Reads accept any stored text and the fallback is one function (`findProductIcon`, guarded with `includes`, so `'constructor'` cannot slip through). The list can change without a migration, exactly as AC-11 asks, and there are tests at every layer (shared schema, `ProductIcon`, the integration "retired key" read).
- The icon snapshot is done properly. It travels through `PricingLine` and `pricedLineSchema`, is written by `newLineValues`, and order views read it only from `order_lines`. An integration test edits the icon after placement and checks that the order still shows the old one, and the fingerprint is untouched.
- Create is solid. Strict schema, defaults and the at-least-one-price refine are in `packages/shared`. Insert and audit share one transaction, with a rollback test when the audit write fails. One `nameTakenAs409` covers both unique indexes. A real concurrent double-submit test asserts `[201, 409]`, and the global general rate limit guard and the per-route `AdminGuard` both apply. The access test covers the new route automatically.
- The migration has its own test, which replays the real statements from the `.sql` file against clashing rows.
- The `@x` cross import is minimal (one re-export) and documented, and Steiger passes with every recommended rule.

## Test coverage
Well covered overall. The shared unit tests cover the list and the create schema. The web tests cover create, 409 on the name field, client validation, search with no results, arrow-key focus, and clearing back to the category icon on edit. Fourteen integration tests cover create, defaults, shop and admin visibility, 409 in any case, the race, bad input, every curated key, audit rollback, 401/403, the audited icon edit, a retired key on read, the snapshot, a null icon line, and the migration rename. The e2e admin journey gains a create step. Gaps are listed under Minor above: the case-insensitive clash on edit, the Enter key, and an icon edit between quote and place. I did not run `pnpm e2e` in this review. Lint, typecheck, the web and shared unit tests, and `admin-product-create.int.test.ts` all pass.
