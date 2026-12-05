### D-1 The admin module is a thin layer over module services
Chosen: a new `admin` module (api only) holds the controllers under `/api/admin/*` and a few orchestrating services. It owns no tables. Each write is a method of the owning module's service (`CustomersService.updateByAdmin`, `CatalogService.updateByAdmin`, `CouponsService.createByAdmin`, `expireByAdmin`, `assignByAdmin`, `SettingsService.updateMany`, the existing template and outbox methods), and that method writes the audit row in the same transaction. Reads that the admin needs live in `OrdersAdminService`, `PaymentsAdminService` and the repositories of the modules. The refunds queue stays in `refunds`, as spec 6 built it.
Alternative: put each admin controller inside its own module, like the refunds queue.
Why: one place lists every admin route, so a test can read them from the app and prove each is behind the guard. Boundaries and audit stay where the data lives.
By: develop

### D-2 Dashboard formulas, exactly as AC-1, with "paid" including refunded orders
Chosen: windows are counted back from the database clock (7 or 30 days, or all time). Orders by status count orders created in the window. Conversion is paid divided by paid plus expired among orders created in the window, where an order that was paid and later refunded still counts as paid (it has `paid_at`). Refund rate is refunded divided by paid among orders whose `paid_at` is in the window. Revenue per currency is the total of orders with `paid_at` in the window minus the total of refunds completed in the window (`refunds.completed_at`), VAT included, one row per currency, never summed. Failed emails are the outbox rows `failed` now, whatever the window. A rate with nothing to divide by is `null`, shown as a dash.
Alternative: count only status `paid` as paid.
Why: a refunded order was paid, and refund rate would be above 100% in some windows otherwise. A refund completed in the window is subtracted even when the order was paid before the window, as AC-1 says "refunded in the window".
By: develop

### D-3 Server side lists share one query shape
Chosen: every list takes `page`, `pageSize` (at most 100), `sort`, `dir` and its filters as query parameters, validated by a shared zod schema, and answers `{ rows, page, pageSize, total }`. Sorts are a closed list per page, and every sort breaks ties on the ID, so pages never repeat or skip a row. Dates are calendar days read in UTC, both ends inclusive. A search escapes `%` and `_`, so they are plain characters. The orders search matches the start of the order ID (so the 8 character order number works) or part of the email stored on the order.
Alternative: cursor paging.
Why: the web table needs "page x of y" and a sortable column. Offset paging is fine at this scale and simple to test.
By: develop

### D-4 Settings: one PATCH for all fields, frozen versus live shown on the page
Chosen: `PATCH /api/admin/settings` takes any subset of the five settings, checks each with its shared schema, answers one 400 listing every bad field (path like `vatRates.GB`), and applies all or nothing. A value that did not change writes nothing and no audit row. `SETTING_META` and `SETTING_BOUNDS` in shared say which settings are frozen onto each order and read the bounds from the zod schemas, so bounds are still written once. The page tells the two kinds apart. `orderExpiryMinutes` and `vatRates` were already copied onto the order at creation (spec 4), and tests now prove it through the admin API.
Alternative: one endpoint per setting.
Why: one Save button for the page, and an out of bounds field never leaves the others half saved.
By: develop

### D-5 Template preview is a server call, not a second renderer in the browser
Chosen: `POST /api/admin/templates/:type/preview` renders the text being edited with fixed sample data (`EMAIL_SAMPLE_VARIABLES` in shared) through the same `renderEmail` that builds real emails, and also returns the validation issues. The page debounces typing and shows the sanitised HTML the server sent. A test proves the preview of a saved text equals the subject and body stored on a real outbox row.
Alternative: render Markdown in the browser.
Why: the spec says the preview uses the same renderer as sending, and a second renderer could drift or miss the sanitising.
By: develop

### D-6 Customer edit lock: row lock on the customer, taken by both sides
Chosen: the admin edit runs in one transaction that locks the customer row `FOR UPDATE`, then asks `OrdersAdminService` whether a pending order exists, then writes. Placing an order takes `FOR KEY SHARE` on the customer row as the last of its locks (products, then coupon, then customer) and refuses with 409 `CUSTOMER_CHANGED` if the country or currency it priced for is no longer the customer's. So an order cannot be created for a region the customer just lost, and an edit cannot slip in while an order is being placed. `KEY SHARE` does not block the counter updates of payment and expiry, and the lock order cannot deadlock with them. Tests hold the lock open, and run many interleavings.
Alternative: check for a pending order without locking.
Why: without a lock two requests at the same moment could break the rule the spec states.
By: develop

### D-7 Absolute stock edit uses the order lock
Chosen: `CatalogService.updateByAdmin` locks the product row with the same `lockByIds` the order flow uses, then writes the new absolute stock and audits it. The stock screen shows how many units pending orders hold (`OrdersAdminService.pendingUnitsByProduct`), for information only: `inStock` is what can be sold now, because reservations are already subtracted. A product must keep a price in at least one currency (400). Stock is limited to 0 through 10 million.
Alternative: stock as a delta.
Why: the spec says absolute, under the same row lock.
By: develop

### D-8 Coupons: expire sets the expiry to now, assign takes emails
Chosen: expire sets `expires_at` to the database clock's now under a row lock, and a second expire is 409 `COUPON_ALREADY_EXPIRED`. Orders that already hold the coupon keep their reservation and can still be paid. Assign takes customer emails (an unknown email is a 400 naming it and nothing is assigned; holders already assigned are skipped, with no audit row when nothing is new). Create keeps the code upper case, unique (409 `COUPON_CODE_TAKEN`). New audit actions `coupon.created`, `coupon.expired`, `coupon.assigned`. The detail shows the latest 100 redemptions with customer and order.
Alternative: assign by customer ID picked from a list.
Why: emails are what an admin has at hand, and the admin module already resolves them through `CustomersService`.
By: develop

### D-9 Bull Board is a controller behind the admin guard (read only since D-14)
Chosen: `@bull-board/api` and `@bull-board/express` 9.14.0 (pinned in the pnpm catalog and in the api, the worker and server-core, because of the dependency parity rule). `QueuesBoardController` at `/api/admin/queues` uses `@UseGuards(AdminGuard)` and then hands the request, with its URL made relative, to Bull Board's Express app. A visitor gets 401 and a customer 403 for the page, its API and its static files, and the errors use the normal problem details. The board reads the same queues as `QueuesService`. The admin sidebar and the dashboard link to it in a new tab. Checked in a real browser: the page loads under Helmet's default policy.
Alternative: `@bull-board/nestjs`, or a middleware that rebuilds the guard.
Why: the controller reuses the guard and the error filter as they are.
By: develop

### D-10 Web structure and the admin look
Chosen: pages `admin` (dashboard, kept), `admin-orders` (list, detail, transactions), `admin-emails`, `admin-settings` (settings and templates), `admin-customers`, `admin-products`, `admin-coupons` (list and detail), `admin-audit`. Related pages share a slice so the pages layer stays under Steiger's limit of 20 slices. New `entities/audit` (labels, metadata view) because the audit page and the order timeline both use it. `shared/ui` got `data-table` (the shadcn pattern over TanStack Table with server side sorting; columns do not sort unless they opt in), `native-select` and `checkbox`. `shared/lib` got `use-list-params` (page, sort and filters live in the URL) and `use-debounced`. `widgets/admin-layout` got the page header, the filter bar and one list frame with loading, error, empty and paging states. Page reads and writes live in each page's `api` segment, because each is used by one page (Steiger's `insignificant-slice`). The look is the existing neutral theme and tokens only: a grouped sidebar (a scrolling row on a phone), cards, tables inside their own scroll container. Selects are native, so the keyboard and phones work with no extra code. Search runs on submit (Enter or the button), not on a timer.
Alternative: one slice per page, or shadcn Select and Combobox.
Why: fewer moving parts, fully keyboard operable, and the lint limits hold.
By: develop

### D-11 No horizontal page scroll at 375px, and what caused a near miss
Chosen: the admin nav row is `relative` as well as `overflow-x-auto`. Without it, the screen reader only text of the Bull Board link was positioned against the page and widened it to 1190px. Every admin page was measured in a real browser at 375px and 1280px (scroll width equals the viewport), and a test keeps the class.
Alternative: hide the nav row on phones.
Why: the row is how a phone reaches the pages.
By: develop

### D-12 Audit list, labels and metadata view
Chosen: the audit page filters by category, action, outcome, actor type and ID, target type and ID and day, and sorts by time. Actors get a label (name and email of an admin or customer, "System", "Visitor") looked up in two batched queries per page. The metadata view shows `changes` as before and after and the other keys as text, never as markup (tested). `AUDIT_ACTION_LABELS` is typed over every action, so a new action must get a label.
Alternative: show raw JSON.
Why: AC-10 asks to open a row's metadata, and before and after values are what an admin needs.
By: develop

### D-13 Indexes for the admin lists, and a cap on a coupon's holders
Chosen: migration `0007_admin_list_indexes` adds `orders (created_at, id)`, `orders (paid_at) where paid_at is not null`, `refunds (completed_at) where status = 'refunded'` and `audit_logs (occurred_at, id)`, so the orders list, the dashboard windows and the unfiltered audit list do not scan and sort the whole table. The coupon detail lists the 100 most recently assigned holders (`COUPON_DETAIL_CUSTOMER_LIMIT`, like redemptions) and the heading shows `assignedCount`. An `expiresAt` in the past is refused when creating a coupon. The failed email retry audit records `status` and `attempts` before and after (the row is locked first).
Alternative: accept sequential scans at seed scale; list every holder.
Why: the spec's reason for server side paging is that lists stay fast as data grows, and an unbounded holder list defeats it.
By: develop

### D-14 Bull Board is read only
Chosen: Every queue is added with `readOnlyMode: true`: the board shows jobs, data, failures and counts, and retry, promote, remove, clean, empty and pause answer 405. This amends D-9. Queue changes go through the audited admin actions (Retry on a failed email, Simulate on a refund).
Alternative: Keeping the write buttons as a deliberate operator exception.
Why: Spec 7 requires every admin write to be audited with before and after values, and Bull Board's writes cannot be (a cleaned `email-dlq` would lose the failure trace silently).
By: develop (whole app review fix)

### D-15 The admin order search uses the primary key for a full ID or the order number
Chosen: A search that is a full UUID is an equality on `orders.id`; one of 8 hex characters (the order number) is a range of it (`id` between `<n>-0000-...` and `<n>-ffff-...`). Both skip the email match, since neither can be part of an address in practice. Any other text still matches the start of the ID or part of the email with `ILIKE`.
Alternative: A generated column with an index, or an expression index on `id::text`.
Why: Pasting an order number is the most common lookup, and the `::text ilike` cast scanned every row. No new migration is needed.
By: develop (whole app review fix)

### D-16 Every list pages by cursor (keyset), with one contract
Chosen: decided by the project owner (spec 7 constraint). Every paged list (admin orders, transactions, customers, products, coupons, coupon redemptions, audit log, failed emails, refunds queue; my orders, my payments, my refunds) takes an optional opaque `cursor` and a `limit` (default 20, 1 to 100) on top of its sort and filters, and answers `{ items, nextCursor, prevCursor }` (`null` at either end), defined once in `packages/shared/src/common/paging.ts` (`cursorQueryShape`, `pagingQueryShape`, `listPageSchema`). `page`, `pageSize`, `hasMore`, `total`, `CUSTOMER_LIST_PAGE_SIZE` and `takePage` are gone. SQL is `keysetPage` in `infrastructure/database`: rows are ordered by (sort column, id) in the requested direction, the next page compares (sort value, id) with the last row of the page, the previous page reverses the comparison and the order and then reverses the rows, a page reads `limit + 1` rows to know whether another exists, and there is no `OFFSET` and no `count(*)`. The sort value travels as `value::text` and is cast back, so timestamps keep their microseconds; every pool connection is opened with `DateStyle=ISO,MDY`, so the text is always ISO (a non ISO `DateStyle` set on the server would otherwise make every timestamp cursor a 400). A NULL sorts as the largest value (last ascending, first descending, Postgres' own default), so an index with no `NULLS` clause serves both directions. A single `or` condition for a nullable sort would lose the `Index Cond` (Postgres reads the index from its start and filters), so `keysetPage` reads such a page in up to two ranges, the values and then the NULLs (ascending) or the NULLs and then the values (descending), each a row comparison or an `is null` test, and calls `fetch` once per range with the rows still missing; the plans test proves an `Index Cond` on a deep page of failed emails by `failed_at` and products by `category`, in both directions; this changes the products `category` sort, where products with no category used to come last in both directions. The `expiresAt` sort of coupons uses `coalesce(expires_at, 'infinity')`, as before. A cursor is base64url JSON (sort, direction, hash of the list and its filters, boundary row, whether the boundary is included) and a short checksum. A cursor that is malformed, damaged, made for another list, sort, direction or filter (my lists also bind the customer), or whose values do not fit the column types, answers 400 `INVALID_CURSOR`; the checksum is not a secret, a hand made cursor can only move to another position of the same list. The admin refunds queue keeps its fixed order (open oldest first, the rest newest first); the direction is part of what the cursor is bound to. A page that emptied under the reader (rows deleted or moved) answers an empty page whose cursor on the side the reader came from includes the boundary row (`prevCursor` after a Next, `nextCursor` after a Previous), so neither way dead ends; every web list frame (the admin and "My" lists and the coupon redemptions card) shows "Nothing is left on this page" with the pager and a "Back to the first page" action whenever the empty page has a cursor to either side, and the empty state only when both are `null`. A refused cursor on the redemptions card offers "Back to the first page" like the other lists. `GET /admin/coupons/:id/redemptions` is new: the coupon detail no longer embeds redemptions (`COUPON_DETAIL_REDEMPTION_LIMIT` is gone) and the page reads them by cursor; the capped holders list stays in the detail. Two lists are not paged, on purpose: the shop catalog `GET /api/products` (seeded, fixed size, admins cannot create products, so it stays a small fixed set) and the holders of a coupon (capped at 100 in the detail; a coupon is assigned by an admin to a handful of customers, and a cursor list for it can be added the way redemptions were if that stops being true). Migration `0008_cursor_paging_indexes` adds a composite `(sort column, id)` index per sort of every list (the name sorts as `lower(name)`, coupon expiry as the `coalesce` expression), makes the customer, status and audit filter indexes end with `id`, and adds partial indexes for the failed emails and the open refunds queue. Web: `useListParams` keeps `cursor` in the URL (every Next, Previous and sort or filter change is a history entry, so Back, Forward and a reload work), a filter or sort change drops the cursor, `CursorPager` (Previous and Next, each disabled at its end) replaces the page numbers and `OlderNewer`, and a refused cursor in the URL offers "Back to the first page". The dashboard keeps its counts. `EXPLAIN` tests (`cursor-paging-plans.int.test.ts`, 40,000 orders and audit rows) prove an index serves the first page, a page 30 pages in and the way back, in both directions, with and without a filter.
Alternative: `OFFSET` with a total; a signed (HMAC) cursor; NULLs always last; one `count(*)` for a total.
Why: offset paging gets slower with depth and repeats or skips rows when rows are inserted while someone walks the list, and a total scans every matching row. Keyset paging costs the same on every page and is exact under inserts. A signed cursor needs a secret in config for no gain, because the cursor never grants anything the list's own filters do not.
By: develop (owner decision)

## ASSUMED (chosen in place of asking; each can be reversed)

- "Orders paid" in the dashboard formulas includes orders that were refunded later (D-2).
- Conversion and orders by status use the creation time, refund rate and revenue use the payment time, refunds in revenue use the completion time (D-2).
- Expiring a coupon leaves reservations of pending orders alone (D-8).
- Admins assign coupons by customer email (D-8).
- Calendar days in filters are UTC days (D-3).
- The template preview uses fixed sample data and a server call (D-5).
- Bull Board 9.14.0 behind a controller with the admin guard, opened in a new tab (D-9).
- A product must keep at least one price; stock edits are limited to 0 through 10 million (D-7).
