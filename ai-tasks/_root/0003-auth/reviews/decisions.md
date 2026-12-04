### D-1 Admins get their own small module
Chosen: a new `admins` module (table, repository, service with `findByEmail` and `findById`, seed) beside `customers`, and `auth` calls it through its service. The seed (`pnpm db:seed:admins`) creates `seed-admin@example.com` as "Seed Admin".
Alternative: put the `admins` table inside the `auth` module.
Why: `docs/initial-decisions.md` calls for a separate `admins` table, and the module rules say a module never reads another module's tables. A module of its own mirrors `customers`, and spec 7 can add admin management to it without touching auth.
By: develop

### D-2 Login tokens and sessions: two tables, `kind` plus a plain `subject_id`
Chosen: `login_tokens` and `sessions` in the `auth` module, each with `kind` (`customer` or `admin`, a CHECK constraint) and `subject_id uuid` with no foreign key. Both store only SHA-256 hex hashes (`token_hash`, `session_hash`, unique). Tokens carry `expires_at` and `consumed_at`; sessions carry `last_used_at`, `expires_at` and `revoked_at`. The raw session ID is 32 random bytes, like the token.
Alternative: one table per kind with a real foreign key, or `customer_id` and `admin_id` columns.
Why: a foreign key would make `auth` import the schema of `customers` and `admins`, which the module boundary forbids. One shape for both kinds keeps the guards and the atomic consume query identical. Customers and admins are never deleted yet; spec 7 can add cleanup if that changes. No index on `expires_at`: nothing queries by it until a purge job exists. Follow-up for a later spec: expired `login_tokens` and `sessions` rows are never purged, so both tables grow without bound.
By: develop

### D-3 The link keeps the token in the URL fragment
Chosen: `<web origin>/login/verify?next=%2Faccount#token=<token>` (admins: `/admin/login/verify`). The token is in the fragment and the safe return path is in the query.
Alternative: `?token=` in the query string.
Why: a fragment is never sent to any server, so the token cannot reach a web server log, a proxy log or a `Referer` header. It also makes AC-7 easier to hold. The page reads it and POSTs it, as the spec asks.
By: develop

### D-4 The verify page waits for a button press
Chosen: the page shows "Continue to your account" and only POSTs the token when the person presses it.
Alternative: submit automatically as the page loads.
Why: the spec's own reason is that scanners burn single use tokens. Some scanners (Microsoft Safe Links, for example) open links in a real browser that runs scripts, so an automatic POST would burn the token for them too. One extra click is a small price. A failed network call keeps the button, so the same link can be retried.
By: develop

### D-5 One endpoint pair per kind, plus shared `me` and logout
Chosen: `POST /api/auth/customer/login-link`, `POST /api/auth/admin/login-link`, `POST /api/auth/customer/session`, `POST /api/auth/admin/session`, `GET /api/auth/me`, `DELETE /api/auth/session`. The login link request answers `202 { status: "accepted" }` for known and unknown emails alike. Creating a session answers 200 with the user.
Alternative: one endpoint with a `kind` field in the body.
Why: the kind decides which table is read and which token kind is accepted, so separate routes make a crossed kind impossible by construction and let each have its own limits. Logout and `me` need no kind, because the cookie says who it is.
By: develop

### D-6 `GET /api/auth/me` answers 200 with `{ user: null }` for a visitor
Chosen: the web app asks `me` on every page. A visitor gets `200 { "user": null }`, a customer or admin gets their details (customers include delivery country and currency, which the Account info page shows).
Alternative: 401 for visitors, and a separate `GET /api/customers/me` for account info.
Why: a 401 on every first visit shows red errors in the browser console for ordinary visitors. A customer endpoint inside `customers` would need `customers` to import `auth` (for the guard) while `auth` imports `customers` (to log in), a module cycle. `me` in `auth` avoids both.
By: develop

### D-7 Three error codes for a refused link, all 401
Chosen: `LOGIN_LINK_USED`, `LOGIN_LINK_EXPIRED` and `LOGIN_LINK_INVALID` (unknown, altered or for the other kind of login). A refused attempt is audited as `auth.login_failed` with the reason, never with the token. A token of the wrong kind is refused without being consumed.
Alternative: one generic code.
Why: AC-2 wants a clear error, and "already used" and "expired" lead to different advice. Telling them apart reveals nothing, since the caller already holds the token. Not consuming on a kind mismatch means a wrong guess burns nothing.
By: develop

### D-8 Link request limits are code in a `RateLimiter`, not named throttlers
Chosen: `RateLimiter.consume` in the security module, using the existing Redis throttler storage (fixed window). The auth controller applies 20 per IP and 5 per email in 15 minutes, separately for the customer and admin login. Every request counts, known email or not. A refused request throws a new `RateLimitedError` (429, code `RATE_LIMITED`), and the problem details filter sets `Retry-After`. The email is hashed before it becomes a Redis key. The session endpoints get a plain `@Throttle` of 30 per minute per IP.
Alternative: two named `@nestjs/throttler` throttlers on the route.
Why: the throttler guard runs before the body is validated, so it sees raw input, and it names its header `Retry-After-email` for a named throttler, but AC-6 asks for `Retry-After`. Counters in Redis hold across instances, which a test with two API apps proves. The throttler storage still fails open if Redis is down, as decided in spec 2.
By: develop

### D-9 Sliding session: at most one write a minute, no cache
Chosen: each guarded request reads the session row by hash. If the session was last used more than a minute ago, one guarded UPDATE moves `expires_at` to now plus 7 days, and the cookie is set again so the browser keeps it as long as the server does. Redis does not cache sessions.
Alternative: write on every request, or cache sessions in Redis.
Why: a write per request is wasteful for a one minute difference in a 7 day window. A cache would let a revoked session live on after logout, and the spec wants logout to be immediate. One indexed read per request is cheap.
By: develop

### D-10 Cookie
Chosen: name `fena_session`, value is the raw session ID, `httpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age` 7 days, `Secure` whenever `NODE_ENV` is not `development`. Logging in as the other kind in the same browser replaces the cookie, so a browser holds one session at a time. The old session row stays until it expires.
Alternative: a `__Host-` prefixed name (needs `Secure`, which breaks plain http local development); one cookie per kind.
Why: AC-2 names the attributes. A single cookie keeps "who is logged in" unambiguous. Listing and ending other sessions is a non goal.
By: develop

### D-11 A sent login email loses its link in the outbox
Chosen: `EmailVariable` got an optional `secret` flag (set on `link` of `magic_link`). When an outbox row is marked `sent`, the values of its secret variables and the rendered HTML and text are replaced with `[removed after sending]`. A row that is not sent yet keeps its content, so retries still resend the same email.
Alternative: leave the link in the outbox row.
Why: the constraint says only the token hash is stored. The outbox necessarily holds the link until the email goes out, but a sent email is never resent, so keeping it after that is pointless. Until sending the link sits in the outbox. A `failed` row keeps the link and the rendered body indefinitely; the token inside is inert after its 15 minutes, so this is accepted, but the row is not scrubbed.
By: develop

### D-12 Audit actions
Chosen: added `auth.login_succeeded`, `auth.login_failed` and `auth.logout` to `auth.login_link_requested`, and an `admin` target type (no migration, the column has no CHECK on target types). A known email is audited as a success with the customer or admin as target. An unknown email is audited as a failure with reason `no_account`, an anonymous actor and no target. No row holds an email address, a token or a link. Audit metadata keeps `kind`, `ip` and a `userAgent` cut to 200 characters.
Alternative: store a hash of the unknown email.
Why: the log must show attempts without becoming a list of probed addresses. IP and time are enough to spot probing.
By: develop

### D-13 Where links point and the dev switch
Chosen: links use the first entry of `WEB_ORIGIN`. `AUTH_LOG_MAGIC_LINKS` accepts only `true` or `false`, defaults to `false`, and `.env.example` sets it to `true`. It is not blocked in production, only documented as local only.
Alternative: a new `WEB_BASE_URL` variable; refusing the switch when `NODE_ENV=production`.
Why: `WEB_ORIGIN` already names the browser origin and avoids another variable that could drift. A hard refusal in production could surprise a demo deployment without a mailbox, and the engineer can see the setting.
By: develop

### D-14 Login mutations live in `pages/login`, not in features
Chosen: the request link form and the open session panel, with their mutations and error messages, sit in `pages/login` (`api`, `model`, `ui`). `log-out` is a feature because the storefront header and the admin sidebar both use it.
Alternative: `features/request-login-link` and `features/open-session`, as `apps/web/AGENTS.md` suggests for writes.
Why: Steiger's `insignificant-slice` rule (CI uses `--fail-on-warnings`) rejects a feature that only one page uses, and the FSD guidance for login forms says single use goes in the page. `apps/web/AGENTS.md` now says so.
By: develop

### D-15 Route guards are loaders; a failed session read means "logged out"
Chosen: `/account/*` and `/admin/*` (not `/admin/login`) use a `requireSession` route loader that reads `me` through the query client (60 s fresh) and redirects to `/login?next=...` or `/admin/login?next=...`. If `me` fails, it redirects too. A customer who opens `/admin` is sent to `/admin/login`, and an admin who opens `/account` to `/login`. `next` is checked with `isSafeRedirectPath` on both the API and the web side, and a customer's `next` may not be in `/admin`, an admin's must be.
Alternative: a guard component that renders a spinner and redirects in an effect.
Why: loaders redirect before any protected page renders, with no flash. The API still enforces every session, so a stale cache only costs a wasted page view. Falling back to the login page lets that page show the real error.
By: develop

### D-16 New web dependencies and generated components
Chosen: `@tanstack/react-query` 5.108.4 (AGENTS.md already planned it) and `lucide-react` 1.87.0 (the shadcn icon library of `components.json`). shadcn components added: input, label, field, alert, avatar, dropdown-menu, skeleton, separator. The shadcn CLI also installed an npm package named `cn` and wrote imports to it; those were rewritten to `@/shared/lib/utils` and the package was removed.
Alternative: hand written inputs and menus.
Why: the spec says shadcn theme, and Radix menus bring the keyboard and focus behaviour for free.
By: develop

### D-17 Visual direction for the login pages
Chosen: the existing neutral shadcn theme, tokens only. A two pane page: a brand pane in `bg-primary` (wordmark, a headline, three plain facts about magic links, soft rounded shapes as the one decorative touch) next to the form on the page background. On a phone the brand pane shrinks to a header bar. The admin login has the same frame with its own copy and an "Admin console" badge. Sent, refused and error states reuse the form's place, move focus to their heading and announce themselves. The header shows "Log in" or an avatar with the name and a menu (Account info or Admin console, Log out). Visitors see an "Admin login" link in the footer; the old "Admin" button in the header was removed. The Account info page is a card with the customer's details and a note that the team manages them.
Alternative: a single centered card.
Why: the UI guide treats a lone card on an empty page as unfinished, and the theme stays the one place that sets colours. Invented, for review: the wordmark treatment "Fena shop", the headlines ("Your orders, one email away.", "The back office of the Fena shop."), the footer line and all microcopy.
By: develop

### D-18 Log out and cached data
Chosen: `DELETE /api/auth/session` revokes the session, answers 204 and clears the cookie; it is safe to repeat and to call with no cookie. The web app then removes every cached query, stores `{ user: null }` as the answer of `me`, and goes to the shop (customers) or `/admin/login` (admins). Logging in clears the cache the same way. If the call fails the person stays on the page, still logged in.
Alternative: invalidate only the `me` query.
Why: nothing cached for one person may show up for the next person on a shared computer.
By: develop

### D-19 Log capture tests use one logger per file
Chosen: the `AUTH_LOG_MAGIC_LINKS=true` test has its own file, and every extra app in `auth.int.test.ts` writes to the same log capture.
Alternative: two apps with different log captures in one file.
Why: Nest and nestjs-pino keep one static logger per process, so the second app took over the first one's output and the "never logged" assertion would have been empty. `packages/server-core/AGENTS.md` notes it.
By: develop

### D-20 The login link request is padded to a fixed minimum time
Chosen: `requestLoginLink` waits until at least 400 ms have passed (`LOGIN_LINK_MIN_DURATION_MS`, helper `atLeast`) before it returns, for known and unknown emails alike. Work that is slower than 400 ms adds no wait. A refused (429) request is not padded: the limit does not depend on whether the account exists.
Alternative: accept the timing difference and record it.
Why: the spec says nobody can learn whether an email has an account from the login page, and the known path does two extra writes. A floor well above the known path's normal time hides the gap for the cost of 400 ms on a page where people wait for an email anyway. Review r1 finding 1.
By: develop

### D-21 Login token and session expiry use the database clock
Chosen: `AuthRepository` sets `expires_at` in SQL (`now() + make_interval(...)`) when it inserts a login token or a session, the same `now()` that `consumeLoginToken`, `findActiveSession` and `touchSession` already compare against. The session service reads the expiry back from the inserted row. When a refused token needs a reason, `findLoginToken` asks the database whether it is expired (`expires_at <= now()`), and `refusalReason` takes that answer instead of a Node `Date`. `loginTokenExpiry` and `sessionExpiry` are gone from `domain/secrets.ts`.
Alternative: keep the Node clock for inserts and also check expiry against a Node timestamp.
Why: expiry was written with the Node clock but judged by Postgres `now()`, so clock skew between the two processes shortened or stretched every link and session. One clock removes the skew, and the sliding window already ran on the database clock. The lengths (15 minutes, 7 days) and every response are unchanged. Integration tests now check that `expires_at` is exactly `created_at` plus the lifetime.
By: develop
