# Review, feat/polish part 2 (1f05c01..fb961fb), 2026-12-05

**Reviewed by**: claude-opus-5-5 (author model not recorded in the branch)
**Scope**: 509 files, branch vs `524f651` (part 2 of spec 0008: AC-1 to AC-5)
**Verdict**: Changes requested

## Summary

Part 2 groups server-core files into sub area folders, splits `orders.service`/`orders.repository`, pulls repeated web UI into `shared/ui` and `widgets/admin-layout`, moves generic helpers to `shared/lib`, trims about 1,500 comment lines and adds the `max-lines` rule. The refactor preserves behavior. I compared the code with comments stripped. The orders split moves every code line unchanged, every repository query keeps its exact text, the UI copy is the same, and every copy that `ErrorAlert`, `DialogActions`, `SelectFilter` and `EmailField` replaced matches the shared version. Lint, typecheck and the web and shared Vitest suites pass. The open problem is AC-1. Its one line JSDoc rule is not met: 273 multi line JSDoc blocks remain (145 of them have more than one sentence), some of them in index files and shared contracts, and so does the named reference file `bootstrap.ts`. D-13 says that work was done.

## Major

### 🟠 AC-1: the reference example `bootstrap.ts` breaks the comment rule it is meant to show, `packages/server-core/src/bootstrap.ts:9`
**Problem**: The spec names this file as the AC-1 reference, and it fails the rule in four places.
- `API_APP_OPTIONS` (lines 9-13) has a 3 line, 3 sentence JSDoc. Its two reasons (body parser off, `abortOnError` off) belong as inline why comments next to `bodyParser: false` and `abortOnError: false`.
- `configureApi` (lines 23-26) has a 2 line JSDoc that lists what the function does ("pino as the app logger, the `/api` prefix, trust proxy, Helmet, a CORS allowlist and a body size limit"). This is the exact case the engineer named, and `src/index.ts:11` already carries a one line JSDoc for it.
- `configureWorker` (line 46) repeats `src/index.ts:13` word for word ("Makes the worker log through pino.") and restates the one line of code. D-13 says a symbol exported through an `index.ts` keeps its JSDoc only there unless the definition holds a reason.
- `runMain` (line 51) restates what the four lines below it do, and `index.ts:15` documents it again.
- This part also wrapped the one line trust proxy comment (lines 30-31) so that its second line is only `// on it).`.

**Why it matters**: The reference file is what the next contributor copies. If it lists what functions do in multi line JSDoc, the rule has no example that shows it.
**Suggested fix**: Delete the definition JSDoc on `configureApi`, `configureWorker` and `runMain` (index.ts documents them). Turn the `API_APP_OPTIONS` block into two short inline comments on the two options. Put the trust proxy comment back on one line, shortened to fit.


**Status**: fixed. The `API_APP_OPTIONS` reasons are inline on `bodyParser` and `abortOnError`; the JSDoc of `configureApi`, `configureWorker` and `runMain` is gone (`index.ts` documents them); the trust proxy comment is one line.
### 🟠 AC-1: 273 multi line JSDoc blocks remain, so "public export JSDoc is one line" is not met and D-13 is inaccurate, across `packages/server-core/src`, `packages/shared/src` and `apps/web/src`
**Problem**: Outside the shadcn files and tests, the source still has 273 multi line `/** ... */` blocks: 173 in server-core, 39 in shared and 61 in web. 145 of them have two or more sentences, and the other 128 are one sentence wrapped over 3 or 4 lines. Patterns:
- **Index files, where the root rule requires one line**: 16 blocks, for example `src/index.ts:19` (`ApiConfig`), `infrastructure/database/index.ts:19` (`withinLastDays`), `infrastructure/config/index.ts:15,20`, `modules/orders/index.ts:3,20`, `modules/refunds/index.ts:1`, `modules/admin/index.ts:1`, `modules/auth/index.ts:10,28`.
- **Shared area files, where `packages/shared/AGENTS.md:18` (written in this part) says "Every export has a one line JSDoc where it is defined"**: 39 blocks, for example `orders/order.ts:6,85,99,230`, `email/email.ts:114,174,185,250,262`, `refunds/refund.ts:18,113,157`, `admin/admin.ts:182,251`, `common/money.ts:10`.
- **Blocks that list what the code does, the pattern the engineer named**:
  - `infrastructure/queue/worker/worker-runner.service.ts:26` ("Starts a BullMQ worker for every `@QueueProcessor` provider ...", 5 sentences)
  - `infrastructure/idempotency/idempotency.repository.ts:17` ("Claims the key in one statement. A new key is inserted. ... Returns the claimed row ...")
  - `modules/payments/payments.service.ts:129` (`handleResult`: "a success records the attempt, marks the order paid, consumes the coupon redemption, counts the order and writes ...")
  - `modules/refunds/processing/refund-processing.service.ts:66` (`handleResult`, the same shape)
  - `apps/web/src/shared/api/api-error.ts:44` (`commonApiErrorMessage` lists the five failures)
  - `apps/web/src/shared/api/http-client.ts:13`
- **Long reasoning kept in JSDoc instead of an inline why comment or AGENTS.md**:
  - `infrastructure/security/origin.guard.ts:11` (8 lines)
  - `infrastructure/idempotency/idempotency.service.ts:41,64` (mostly restates the idempotency paragraph of `packages/server-core/AGENTS.md`)
  - `modules/refunds/processing/refund-processing.service.ts:22` (restates the Refunds paragraph of the same file)
  - `modules/refunds/refunds.schema.ts:25`
  - `apps/web/src/pages/shop/checkout/api/place-order-mutation.ts:8` (7 lines)

D-13 says "multi line JSDoc became one line or an inline `//` why comment". The code does not match that entry.

**Why it matters**: AC-1 is a `review` criterion, and this part exists to meet it. The decision log tells the owner it is done when it is not.
**Suggested fix**: Do one mechanical pass.
1. Every index.ts and shared area JSDoc becomes one line, shortened if needed (the line can run to about 100 characters).
2. Every definition JSDoc that lists what the code does is deleted.
3. In a block that holds a real reason, keep one line as the summary and move the reason to an inline `//` next to the line it explains, or drop it where `AGENTS.md` already says it (idempotency, refunds processing).

Then correct D-13. The script that found these is easy to rerun: find every `/**` line that has no `*/` on the same line, in `src/` and outside `shared/ui` and tests.


**Status**: fixed. All 273 blocks were rewritten (a script finds none left): every index and shared contract JSDoc is one line, what-lists are dropped, and the real reasons are inline `//` comments or left to `AGENTS.md`. D-13 is corrected.
## Minor

### 🟡 D-18: the web functions have no reason, and three backend or web entries split easily, `apps/web/src/pages/admin/emails/ui/admin-emails-page.tsx:27`
**Problem**: D-18 gives a reason for each backend function ("one algorithm or one transaction") but lists `useCheckout`, `usePlaceOrderAction`, `useTemplateDraft`, `readDraft`, `createLocalStore`, `AdminEmailsPage` and `CreateCouponForm` with no reason. Measured without JSX, comments or blank lines, most of the 24 functions over 40 lines are 41 to 52 lines and read top to bottom, so keeping them holds up (the lock order paths, `priceOrder`, `planReorder`, `buildTimeline`, `toProblem`, and the hooks that mostly return an object literal). Three do not:
- `AdminEmailsPage` (46 lines) keeps its table columns inline. Every other admin list page moved its columns to `ui/<area>-columns.tsx` under D-16. The reason here is that the action column needs `retry`. An `emailColumns(retry)` factory, or a cell component that receives the mutation, solves that.
- `readDraft` (`pages/admin/settings/model/settings-form.ts:48`, 52 lines) is two separate phases: parse and validate, then compute the changes. The second phase is five near identical `if (candidate.x !== stored.x)` blocks.
- `keysetPage` (`infrastructure/database/paging/keyset.ts:47`, 64 lines). D-18's reason ("one query plan in two ranges") covers the fetch loop. The second half (empty page cursors, `before` and `after` encoding, `nextCursor` and `prevCursor`) is a separate step that would read better as `pageResult(rows, boundary, mode, hasMore)`.
- `useListParams` (`shared/lib/use-list-params.ts:84`) is the longest at 79 lines. It is justified as five callbacks over shared URL state, which is acceptable, but it is near double the limit.

**Why it matters**: AC-1 lets a long function stay only when splitting hurts reading and the reason is logged. Here the reason is missing for half the list, and one entry breaks a pattern the same part set up.
**Suggested fix**: Move the email columns into `ui/emails-columns.tsx`, split `readDraft` into its two phases, and either pull out the result building of `keysetPage` or log why not. Give each remaining web entry its own reason in D-18.


**Status**: fixed. `AdminEmailsPage` columns are in `ui/emails-columns.tsx` (`emailColumns(retry)`), `readDraft` is split into parse, schema errors and changes, `keysetPage` builds its result in `pageResult`, `useListParams` lost `readSort`, `writeSort` and `useChangeAndRestart` (58 lines left, reason logged), and D-18 now gives each remaining entry its reason.
### 🟡 AC-3: the orders module root still mixes three sub areas, and the new D-11 files went straight to it, `packages/server-core/src/modules/orders/`
**Problem**: Other modules gained `session/`, `outbox/`, `templates/`, `processing/`, `lifecycle/` and `access/`. The orders root still holds 13 files, and the D-11 split added three more there:
- Placement: `orders.service.ts`, `order-pricing.service.ts`, `order-records.ts`, `shopper.service.ts`.
- Admin reads: `orders-admin.service.ts`, `order-listing.repository.ts`, which also serves `listMine`.
- Reorder and timeline: `order-reorder.service.ts`, `order-timeline.service.ts`.

AC-3 says "a module ... with several files of one sub area groups them in a folder".
**Why it matters**: This is the module the next reader opens first. It is also the one place where the grouping rule this part introduced is not applied.
**Suggested fix**: Either group placement (for example `placement/` holding pricing, records and shopper) or log in D-10 or D-11 why the orders root stays flat (for example, that these are the module's core use cases).


**Status**: fixed. Placement, admin reads, reorder and timeline files moved into sub area folders (D-22); `orders/index.ts` exports the same names.
### 🟡 Comment trimming removed why comments that carried invariants or gotchas, `packages/server-core/src/modules/orders/orders.service.ts:218`
**Problem**: Most of the 1,500 removed lines were what comments, but some gave a reason the code does not show:
- `reserveStock` lost "Ascending product ID order, the same order the rows were locked in." The loop deliberately iterates `products` (locked order), not `request.items`. Changing that would reorder the stock updates against the lock order that `AGENTS.md` requires.
- `orders.schema.ts:110` (`position`) lost "Cart order, so the order page lists lines the way the customer saw them."
- `refunds.schema.ts:43-49` lost the column invariants: `rejection_reason` is set exactly when the status is `rejected`, `failure_reason` exactly while it is `refund_failed`, `simulated_outcome` from `processing` on, and `attempts` counts each move to `processing`.
- `auth.service.ts:102` lost the security note "Development aid only: never reached unless AUTH_LOG_MAGIC_LINKS=true".

**Why it matters**: AC-1 keeps a why comment "wherever the code alone would leave a reader guessing". These four do.
**Suggested fix**: Restore these as one line inline comments.


**Status**: fixed. The lock order note in `reserveStock`, the `position` comment, the refunds column invariants and the `AUTH_LOG_MAGIC_LINKS` security note are back as short comments.
### 🟡 AC-4: `apps/web/AGENTS.md` states the placement rule, then contradicts it two bullets later, `apps/web/AGENTS.md:37`
**Problem**: Line 32 states pages first: one page's queries and mutations live in that page's `api/`. Lines 37-38 still say "Reads live in `entities/<x>/api`" and "Writes live in `features/<action>/api/<action>-mutation.ts`, one `useMutation` per user action". The code follows line 32: every admin page and the checkout keep their own `api/`.
**Why it matters**: AC-4 asks that `apps/web/AGENTS.md` "states the rule once". A reader who follows lines 37-38 creates exactly the single use features that Steiger's `insignificant-slice` rejects.
**Suggested fix**: Narrow lines 37-38 to code used by more than one page, or fold them into the line 32 rule.


**Status**: fixed. The reads and writes bullets and `docs/initial-decisions.md` now say "shared by two or more pages", so the "Where code lives" bullet is the one placement rule (D-24).
## Nits
- ⚪ `packages/server-core/src/modules/orders/orders.service.ts:134`: the `issueReplayToken` JSDoc repeats the last sentence of the `place` JSDoc (lines 83-84). Keep one.
  **Status**: fixed
- ⚪ `packages/server-core/src/modules/orders/orders.service.ts:145`: `scheduleExpiry` is a 4 line wrapper that exists mainly to carry its comment. An inline comment at the call site does the same job.
  **Status**: fixed
- ⚪ About 20 source comments were reflowed so their last line is one or two words (`refunds.schema.ts:65` `// break.`, `order-listing.repository.ts:100` `// subquery.`, `notifications.schema.ts:54` `// ID.`, `shared/src/settings/settings.ts:4` `// it.`, `admin-templates-page.tsx:72` `// text.`, `admin-list-view.tsx:75`, `login-link-form.tsx:31`). Trim a word so each fits on one line.
  **Status**: fixed
- ⚪ `packages/shared/src/catalog/customer.ts:4` ("as in the brief") and `apps/web/src/pages/shop/checkout/ui/email-step.tsx:17` ("the brief asks for it") point to a requirements document from code. That is the kind of reference AC-1 moves out.
  **Status**: fixed
- ⚪ `packages/shared/AGENTS.md:18` says "a helper only its own file uses stays unexported", but under D-12 `extractTemplateVariables` is now public, and only `email.ts` and a test use it. Either state the exception or keep it file local and test it through `templateVariableIssues`.
  **Status**: fixed
- ⚪ `apps/web/src/pages/admin/products/model/product-form.ts:107`: `failed || !parsed.success` repeats a check `failed` already includes. It is there only for type narrowing, so test `parsed.success` alone.
  **Status**: fixed
- ⚪ `apps/web/src/pages/shop/order-detail/ui/request-refund-dialog.tsx:17`: `failure: { error: unknown } | null` wraps one value. `error: unknown` with `isError: boolean`, or the mutation itself, reads more plainly.
  **Status**: fixed
- ⚪ D-21 leaves out `packages/server-core/src/infrastructure/logging/logger-options.test.ts`, whose imports also changed for the moved path.
  **Status**: fixed

## Strengths
- The orders split preserves behavior exactly. The code lines of the old `orders.service` and `orders.repository` match the new five files line for line, as a multiset with comments and imports removed. The only differences are the new method signatures. Every SQL text in `OrderListingRepository` is byte identical, which meets the "SQL unchanged" constraint.
- The shared UI extraction is faithful. All 27 replaced destructive alerts had the same icon, and `Alert` already sets `role="alert"`. All 7 dialog footers map onto `DialogActions` with their own cancel labels ("Keep it active", "Keep my text", "Close" on failure). All 11 native select filters keep their labels, "Any ..." text and option order, including "No category" last. A diff of every UI string, old against new, shows no copy change.
- `useListParams` now reuses `useCursorParam` instead of duplicating the cursor logic, and the extracted `product-form.ts` keeps the error order and the dirty check equivalent to the inline version.
- There are no spec, AC or D-numbers left in source. Every export in server-core, web and tools/e2e is used outside its file, and lint, Steiger, typecheck and the web (220) and shared (32) Vitest suites pass.

## Test coverage
This part changes no behavior, and the tests changed only for moved paths, as D-21 says (plus `logger-options.test.ts`). The extracted web logic is covered at component level: product edit and save in `admin-lists.test.tsx`, checkout and refund in `shop.test.tsx` and `refunds.test.tsx`. The new `pages/admin/products/model/product-form.ts` and `pages/admin/settings/model/settings-form.ts` are pure functions. `settings-form` has a unit test, but `product-form` (`diffProduct`, `isDirty`) has none, which would be cheap to add now that it is a pure module. I did not run the server-core integration suite or `pnpm e2e` (they need Docker). `OrderPricingService` and `OrderListingRepository` are only exercised there.
