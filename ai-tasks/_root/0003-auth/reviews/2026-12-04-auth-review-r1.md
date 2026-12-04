# Review, HEAD (e05c0f4 feat: add magic link auth), 2026-12-04

**Reviewed by**: Claude Opus 5.5 (author model not recorded in the branch)
**Scope**: 107 files, branch vs main (merge base 3d16326)
**Verdict**: Approve with nits

## Summary

The change adds magic link login for customers and admins: hashed single use tokens consumed by one guarded UPDATE, hashed Postgres sessions with a throttled sliding expiry, `CustomerGuard` / `AdminGuard` / `assertOwnedBy`, Redis backed per email and per IP limits with `Retry-After`, outbox delivery that scrubs the link once sent, and the web login, verify, account and header surfaces with loader guards and a checked `next`. The security core is sound and every `test` criterion (AC-1 to AC-7) is proven by an integration test against real Postgres, Redis and Mailpit, including the parallel consume race and the cross instance limit. All five CI gates pass locally (`pnpm test` 258/258, lint + Steiger, typecheck, format:check). The remaining issues are small: a timing side channel on the link request, a silent logout failure in the UI, and a few untested branches.

## Minor

### 🟡 Known and unknown emails take measurably different paths on the link request, `packages/server-core/src/modules/auth/auth.service.ts:68`
**Status**: fixed (D-20: the link request now answers no sooner than 400 ms, `atLeast` in `auth/min-duration.ts`; integration test checks both paths)
**Problem**: For an unknown email the request does one SELECT and one audit INSERT. For a known email it does the SELECT, then INSERTs into `login_tokens`, validates and INSERTs into `email_outbox`, then the audit INSERT, all before the 202 is sent. The response bodies are identical, but the latency is not: two extra round trips inside the transaction.
**Why it matters**: The spec outcome says "Nobody can learn whether an email has an account from the login page." A timing probe can tell the two cases apart. The per email limit (5 per 15 minutes per kind) makes this slow to exploit, and checkout (spec 4) will reveal emails outright, so the practical risk is low. The gap is still real and not recorded anywhere.
**Suggested fix**: Either pad the link request to a fixed minimum duration (for example, await the larger of the work and a constant floor before answering), or log a decision entry that accepts the residual timing channel, naming the per email limit and spec 4's checkout as the reasons.

### 🟡 A failed logout gives no feedback, `apps/web/src/widgets/storefront-layout/ui/account-menu.tsx:86`
**Status**: fixed (`LogOutFailure` alert in the menu, which now stays open on failure, and under the sidebar button; router tests for both)
**Problem**: `useLogOut` only handles `onSuccess`. When `DELETE /api/auth/session` fails (network, 5xx, rate limit), the dropdown item closes the menu and nothing is shown. `LogOutButton` (`apps/web/src/features/log-out/ui/log-out-button.tsx:20`) re-enables itself with no message either. D-18 says "If the call fails the person stays on the page, still logged in", and that is what happens, but the person has no way to know the click failed.
**Why it matters**: On a shared computer someone who thinks they logged out walks away with a live session. That is the case D-18 was written to protect.
**Suggested fix**: Show an error toast or inline alert on mutation error, for example "We could not log you out. Try again." in both the menu and the sidebar button, and add a router test for the failure path.

### 🟡 Cross kind landing rules after login have no test, `apps/web/src/entities/session/lib/destination.ts:14`
**Status**: fixed (`entities/session/lib/destination.test.ts`)
**Problem**: `destinationAfterLogin` sends a customer whose `next` points into `/admin` to `/account/info`, and an admin whose `next` points outside `/admin` to `/admin`. No test exercises either branch. The router tests cover only same kind `next` values and the `//evil.test` drop. `isSafeRedirectPath` itself is tested in `packages/shared/src/contracts.test.ts`.
**Why it matters**: This is redirect logic on the login path, and D-15 relies on it. A regression would only show up in `/check verify`.
**Suggested fix**: Add a small unit test for `destinationAfterLogin` and `loginUrl` covering: a customer with `next=/admin/x` lands on `/account/info`; an admin with `next=/account/info` lands on `/admin`; `/admin` counts as admin while `/administrator` does not; an unsafe `next` falls back to each kind's home.

## Nits

- ⚪ `packages/server-core/src/modules/auth/auth.controller.ts:137`, the per email limit keys on `body.email.toLowerCase()`, while the lookup uses `normalizeEmail`. They are equivalent today because zod already trimmed the email. Use `normalizeEmail` so the two cannot drift apart. **Status**: fixed (uses `normalizeEmail`)
- ⚪ `packages/server-core/src/modules/security/rate-limiter.ts:12`, the comment says hashing means "no personal data is stored" in Redis, but an unsalted SHA-256 of an email can be reversed with a dictionary. Either use an HMAC with a server secret or soften the comment. The keys live only 15 minutes. **Status**: fixed (comment softened, no longer claims no personal data)
- ⚪ `packages/server-core/src/modules/auth/session-cookie.ts:39`, the `Secure: false` in development branch of AC-2 is untested. Only the test environment, which sets `Secure`, is asserted. A one line unit test of the cookie options for `development` would pin it down. **Status**: fixed (unit test of cookie options for development, test and production)
- ⚪ `packages/server-core/src/modules/auth/session-cookie.ts:14`, `readCookie` takes the first `fena_session` in the header. A sibling subdomain could plant a more specific cookie first (cookie tossing). D-10 rejected `__Host-` for plain http dev. Using `__Host-fena_session` whenever `Secure` is on would close this for deployed environments. **Status**: skipped (`__Host-` renames the cookie that AC-2 and D-10 fix, and breaks http dev; revisit when deploying)
- ⚪ `packages/server-core/src/modules/auth/auth.controller.ts:94`, `GET /api/auth/me` and the session responses carry personal data and `Set-Cookie` but no `Cache-Control: no-store`. Adding it costs nothing. **Status**: fixed (`Cache-Control: no-store` on me, both session endpoints and logout)
- ⚪ `ai-tasks/_root/0003-auth/reviews/decisions.md` D-11, the claim that a link sits in the outbox "for at most its 15 minute life" is not accurate. A `failed` row keeps the link and the rendered body indefinitely, though the token is inert after 15 minutes. Reword the entry so it does not overstate the guarantee. **Status**: fixed (D-11 reworded)
- ⚪ `packages/server-core/src/modules/auth/auth.schema.ts:12`, expired `login_tokens` and `sessions` rows are never purged (D-2 defers this). Track it for a later spec, since both tables grow without bound. **Status**: fixed (D-2 now names the purge as a follow-up for a later spec)
- ⚪ `apps/web/src/pages/login/ui/open-session-panel.tsx:49`, the refusal block uses `role="alert"` and also moves focus to its heading, so some screen readers announce it twice. One of the two is enough. **Status**: fixed (dropped `role="alert"`, focus on the heading announces it)
- ⚪ `packages/server-core/src/modules/auth/auth.controller.ts:132`, the per IP limit keys on the full address. With IPv6, one client can rotate through a /64. The per email limit still holds, so this only matters for the per IP rule. **Status**: skipped (per email limit still holds; subnet grouping is a new feature, not a fix)

## Strengths

- The single use guarantee is correct by construction: one `UPDATE ... WHERE consumed_at IS NULL AND kind = $ AND expires_at > now() RETURNING` inside the transaction that opens the session. `auth.int.test.ts` "lets exactly one of two simultaneous requests win" proves it with three parallel POSTs (200, 401, 401). Tokens of the wrong kind are refused without being burnt, and a test proves that too.
- Secret handling is careful end to end. 32 byte tokens and session IDs are stored only as SHA-256. The token travels in the URL fragment (D-3), so it never reaches a server log or a `Referer`. The verify page POSTs only on a button press (D-4), which defeats scanners that run scripts. The outbox drops the link and the rendered body once sent, and tests assert that neither the token nor the session ID appears in the database or the logs.
- Guards and ownership are small and correct: 401, 403 across kinds, and 404 for another customer's record, with identical bodies for "not yours" and "missing", proven through a probe controller. Rate limits run in an atomic Lua script, emit `Retry-After`, ignore case, count unknown emails too, and are proven across two API instances.
- The web side follows FSD cleanly (Steiger passes with `--fail-on-warnings`). D-14 explains the single use feature placement, colors are tokens only (no literal or palette classes in the diff), and `next` is checked on both sides and only ever used for same origin SPA navigation, so it cannot cause an open redirect.

## Test coverage

`pnpm test` passes (31 files, 258 tests).

Every `test` criterion is proven by an integration test:

- **AC-1**: known and unknown emails, the outbox, Mailpit, the audit outcome, and no email address in audit rows.
- **AC-2**: cookie attributes, reuse, the parallel race, expiry, an altered token, and only hashes stored.
- **AC-3**: crossed kinds in both directions.
- **AC-4**: the slide, expiry, and logout returning 401.
- **AC-5**: 401, 403 both ways, and 404 for ownership.
- **AC-6**: per email, per IP, across instances, and per kind.
- **AC-7**: the `true` case in its own file, the `false` case over every issued token. Request scoped Nest `Logger` lines go to the request's pino logger, so the capture is not vacuous.

The web router tests cover AC-8's guards, header, account info, the always same message, the refusal codes, and retry after a network failure.

Gaps:

- The cross kind `destinationAfterLogin` branches are untested (Minor above).
- The logout failure path is untested (Minor above).
- The `Secure: false` development cookie branch is untested (Nit).

AC-8 and AC-9 are marked `verify` and still need `/check verify` against the running app with the seeded accounts.
