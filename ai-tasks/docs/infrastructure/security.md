# Security plumbing

`infrastructure/security/`. Auth itself (sessions, guards) is in [../modules/auth/](../modules/auth/).

## OriginGuard (`origin.guard.ts`)

Refuses a state changing request (not GET/HEAD/OPTIONS) that carries a session cookie unless it comes from an allowed `Origin`, or has `Sec-Fetch-Site: same-origin|none`, or an allowed `Referer`. CSRF defence on top of the `SameSite=Lax` cookie and CORS. Tests acting as the browser use `browserRequest` from `test/helpers/http.ts`; plain supertest sends none of the three headers.

## Rate limits

Three layers, all counted in Redis so they hold across instances:

| Layer | Where | Key | Limit |
| --- | --- | --- | --- |
| General | `rate-limit/general-rate-limit.ts` (`GeneralRateLimitGuard`, registered by `AuthModule`) | session, else IP | 300 reads, 60 writes a minute (`GENERAL_READ_LIMIT`, `GENERAL_WRITE_LIMIT`, token `GENERAL_RATE_LIMITS`) |
| Per route | `@Throttle` with `redis-throttler.storage.ts` | route + client | Set per route |
| Body keyed | `RateLimiter.consume` (`rate-limit/rate-limiter.ts`) | a value such as an email | Login per email, checkout lookups per IP, pay 10 per order a minute, tickets 5 an hour per client |

- A request with a session cookie first pays into a per address cap (10x the general limit, `GENERAL_ADDRESS_CAP_FACTOR`) before its session is looked up, so floods cost no Postgres read.
- The session lookup for the client key is cached per cookie for 30 s in process (`RateLimitClientResolver`).
- Admins are limited too.
- Over a limit: 429 with `Retry-After`.
- **Fails open**: with Redis down, requests pass (after up to ~6 s of command timeouts). Documented as a known limitation.
- Tests: `createApiTestApp` lifts the general and ticket limits; tests of the limits override the tokens through `customize`.

## Other measures (and where)

| Measure | Where |
| --- | --- |
| Helmet headers, CORS to `WEB_ORIGIN`, body limit | `bootstrap.ts` |
| HSTS off in development | `bootstrap.ts` |
| Hashed login tokens and session IDs | `modules/auth/domain/secrets.ts` |
| 404 for another customer's record | `modules/auth/ownership.ts` (`assertOwnedBy`) |
| Equal timing for known and unknown login emails | `modules/auth/min-duration.ts` (`atLeast`) |
| Secrets scrubbed from logs | `infrastructure/logging/scrub.ts` |
| HTML of templates sanitised | `modules/notifications/domain/render-email.ts` |
