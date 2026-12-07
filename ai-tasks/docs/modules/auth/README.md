# Auth module

`modules/auth/`. Magic link login, Postgres sessions, guards, ownership. Tables: `login_tokens`, `sessions`.

## Routes (`auth.controller.ts`, under `/api/auth`)

| Route | Does |
| --- | --- |
| `POST customer/login-link` | Queue a login link email for a customer (always 202) |
| `POST admin/login-link` | Same for an admin |
| `POST customer/session`, `POST admin/session` | Exchange the token for a session cookie |
| `GET me` | Who is logged in; never an error for a visitor |
| `DELETE session` | Log out |

## Login link flow (`auth.service.ts`, `domain/login-link.ts`, `domain/secrets.ts`)

1. Request: rate limited per email and IP (`domain/login-limits.ts`); answered in a minimum duration (`min-duration.ts`, `atLeast`) so known and unknown emails take the same time; always "if an account exists, we sent a link".
2. For a known active customer, in one transaction: lock the customer row after the first read and work from the locked row, insert a `login_tokens` row with only the SHA-256 hash of a random token (15 minute life), enqueue the `magic_link` email through the outbox. The raw link sits only on the unsent outbox row (a `secret` template variable) and is scrubbed once sent.
3. A suspended customer: still 202, no token row, an `account_suspended` email once per suspension (`OutboxService.hasQueuedSince`), an audit row with reason `suspended`.
4. A deleted account is treated as an unknown email.
5. The link puts the token in the URL fragment (`#token=`); the web page POSTs it.
6. Verify: hash, find, check unused and unexpired, mark used, then open a session. A suspended account answers 401 `LOGIN_ACCOUNT_SUSPENDED` and spends the link.

## Sessions (`session/session.service.ts`, `session/session-cookie.ts`)

- A random ID in the `fena-test-task-session` cookie: `httpOnly`, `SameSite=Lax`, `secure` outside development. Only its SHA-256 hash is stored.
- `createSession` takes the customer row `FOR KEY SHARE` (`CustomersService.lockForLogin`) after the token row, so a suspension or deletion either waits and then revokes it, or committed first.
- Lifetimes (`sessionLifetime(kind)`): customer slides 7 days from last use; admin slides 12 hours and ends 24 hours after login (`least(now() + 12h, created_at + 24h)`). Cookie `Max-Age` follows.
- `touchSession` rewrites `expires_at` at most once a minute (no index on `expires_at` on purpose, to keep updates HOT).
- `SessionService.revokeAll` ends every session of a customer (suspension, deletion).

## Guards and helpers (`auth.guards.ts`, `ownership.ts`, `admin-actor.ts`)

| Use | How |
| --- | --- |
| Customer only route | `@UseGuards(CustomerGuard)` + `@CurrentPrincipal()` |
| Admin only route | `@UseGuards(AdminGuard)` |
| Guest or customer | `@UseGuards(OptionalSessionGuard)` + `@OptionalPrincipal()` (never refuses) |
| Read a customer's record | `assertOwnedBy(record, principal)`: another customer's record is 404, not 403 |
| Audit actor of an admin write | `adminActor(principal)` |

No session is 401; an admin on a customer route or a customer on an admin route is 403.

## Rules

- Never store a token or session ID unhashed.
- The login page must never reveal whether an email exists (checkout is the deliberate exception, in orders).
- `AuthCoreModule` holds the repository and purges without HTTP, guards or Redis (used by maintenance).

## Tests

`test/integration/auth.int.test.ts`, `auth-log-links.int.test.ts`, `account-suspension.int.test.ts`.
