# Review, feat/polish (part 1, commit 635a448), 2026-12-05

**Reviewed by**: claude-opus-5-5 (author model not stated; fresh reviewer, did not write the code)
**Scope**: 27 files, branch vs main (only `b9e140b..635a448`, the part 1 commit)
**Verdict**: Approve with nits

## Summary
Part 1 covers AC-12 to AC-15. Email money values now come from `formatMoney`, and data migration `0009` rewrites only an untouched default. The template preview counts as a read through a `@CountAsRead()` route decorator. A `RouteFallback` set as `HydrateFallback` on the two route trees that hold session loaders removes the React Router warning, and `ignoredBuiltDependencies` silences the install notice. Every acceptance criterion is met and has a test that would fail if the code regressed. All nine decision log entries hold up. I found nothing above a nit.

## Nits
- ⚪ `packages/shared/src/email/email.ts:57`: the `currency` variable is still offered to admins with the description "Order currency code". An admin who adds `{{currency}}` after an amount, or whose edited template kept the old wording (which `0009` leaves alone, as AC-12 requires), now gets `£34.80 GBP`. Consider a description such as "Order currency code (amounts already include the sign)" so the template editor warns about it.
  **Status**: fixed (the `currency` description now says amounts already include the sign)
- ⚪ `packages/server-core/drizzle/0009_emails_show_currency.sql`: there is a short deploy window. Outbox rows are rendered on their first delivery attempt (`email-delivery.service.ts:44`), not when they are queued. A confirmation queued by the old code (`216.00`, currency separate) and delivered after `0009` has run shows no currency at all. New code running before the migration shows `£216.00 GBP`. Both are cosmetic and self-heal. Worth one line in the deploy notes: run the migration and roll out the code together, with the relay drained.
  **Status**: fixed (deploy note added to `packages/server-core/AGENTS.md` under Email: ship migration and code together with the relay drained)
- ⚪ `apps/web/AGENTS.md:47`: the rule says a route with a `loader` "sits under a route that has `HydrateFallback`". The admin route has both on the same route object, so "on or under" would be accurate.
  **Status**: fixed (the rule now says the fallback is on the route or on a route above it)
- ⚪ `apps/web/src/app/routes/hydrate-fallback.test.tsx:10`: `warningOnce` uses one global key (`route-fallback`). The `/admin` case therefore proves the admin fallback only because the `/account/info` case before it did not warn. The order is correct and the comment explains why the file is separate, so this is fine as it stands. If anyone reorders or adds cases, the coupling is invisible.
  **Status**: fixed (the test comment now says a warning hides later ones, so failures are read top down)

## Strengths
- The `0009` tests cover the cases that matter: an untouched previous default is upgraded, and an edited body is left alone. A template whose subject was edited but whose body is still the default is also left alone, which `0005` never checked. Re-running the migration is a no-op. The `0005` cases were kept, with their output pinned as a literal (D-4), so the history of migrations stays tested.
- The rate limit test proves AC-13 with the real numbers: 70 previews and then a successful Save from one admin. A small-limit test shows that previews drain the read budget, including a `GET`, and that Save still drains the write budget while previews keep working.
- The `0009` snapshot is the `0008` snapshot exactly, apart from key order and `id`/`prevId` (checked with `jq -S`), so the data-only migration does not bring schema drift with it.
- D-9 checks out. The packages in `node_modules/.pnpm` with `install`, `preinstall` or `postinstall` scripts are exactly `@swc/core` and `esbuild` (already in `onlyBuiltDependencies`) plus the four now in `ignoredBuiltDependencies`.
- Removing `formatMinorAmount` and `asEmailAmount` (D-2) leaves no callers, so the old wording cannot come back through an unused helper.
- I checked the new comments against the repo rule. They explain why (the vitest `env`, the hydrate test file, the pnpm list, the migration header) and none of them cites a spec or an AC. The diff even drops an old `(AC-8)` from a `describe` title.

## Test coverage
Every AC has a test that would fail if the code regressed:
- **AC-12**: the confirmation variables unit test, the confirmation text in Mailpit (`payments.int.test.ts`, including `Discount: £20.00 (coupon …)` and `Total paid: £216.00`), the refund text (`refunds.int.test.ts`), the preview sample (`admin-settings.int.test.ts`) and the four `0009` migration cases.
- **AC-13**: the two new cases in `general-rate-limit.int.test.ts`.
- **AC-14**: `hydrate-fallback.test.tsx`. I checked it against the React Router 8.5.3 source: an ancestor's `HydrateFallback` is used, and the warning fires only when no matched route has a fallback. The only loaders are on `/account` and `/admin`, so no other page can trigger the warning.
- **AC-15**: checked against the packages that have install scripts, as listed under Strengths.

I ran these myself and all passed: `hydrate-fallback.test.tsx` (2), `confirmation-email.test.ts` (3), `email-template-upgrade.int.test.ts` plus `general-rate-limit.int.test.ts` (23). I did not run the e2e change (`shopper-journey.e2e.ts`, now `Total paid: ${total}`). Web and email both use the en-GB `formatMoney`, so the comparison should hold, including thousands separators, but `pnpm e2e` should be confirmed in CI because this touches a user flow.
