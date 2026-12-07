# Request lifecycle (API)

The order every request passes through, and where each step lives.

1. **Bootstrap** (`bootstrap.ts`, `configureApi`): global prefix `/api`, Helmet headers, CORS limited to `WEB_ORIGIN` with credentials, body size limit, pino logger. `TRUST_PROXY` decides whether `request.ip` comes from `X-Forwarded-For`.
2. **Request context** (`infrastructure/logging/request-context/`): assigns a request ID that reaches every log line, audit row (`request_id`), outbox row and job.
3. **OriginGuard** (`infrastructure/security/origin.guard.ts`): a state changing request that carries a session cookie must come from an allowed `Origin` (or `Sec-Fetch-Site: same-origin|none`, or an allowed `Referer`). CSRF defence on top of `SameSite=Lax`.
4. **General rate limit** (`infrastructure/security/rate-limit/general-rate-limit.ts`): 300 reads and 60 writes a minute per client, counted in Redis. Client = live session, else IP. A request with a session cookie first pays into a per address cap (10x the limit) before the session is looked up, so a flood costs no Postgres read. Health routes skip it (`@SkipGeneralRateLimit()`); a read-only POST uses `@CountAsRead()`.
5. **Per route limits**: `@Throttle` (Redis storage) or `RateLimiter.consume` for limits keyed on a body value (an email). Over a limit: 429 with `Retry-After`.
6. **Guards** (`modules/auth/auth.guards.ts`): `CustomerGuard`, `AdminGuard` or `OptionalSessionGuard`. No session: 401. Wrong kind: 403.
7. **Validation**: zod DTOs from `packages/shared` via `nestjs-zod`. Failure: 400 `VALIDATION_FAILED` with field issues.
8. **Controller**: thin. Reads the principal (`@CurrentPrincipal()` / `@OptionalPrincipal()`), calls one service method.
9. **Service**: the use case. Opens a transaction with `TransactionRunner.run`, calls domain functions, repositories, other modules' services, `AuditService.record`, `OutboxService.enqueue`.
10. **Errors** (`infrastructure/errors/problem-details.filter.ts`): every thrown `DomainError` subclass becomes `application/problem+json` with `status`, `title`, `detail` and a stable `code`. Unknown errors become 500 without internals.

## Rules for new routes

- Path under `/api`; admin routes under `/api/admin` in `modules/admin` behind `AdminGuard`.
- Body and query schemas in `packages/shared`, never inline.
- Throw typed errors from `infrastructure/errors` (or a module's `*.errors.ts`), never build a response by hand.
- A write that must not repeat takes an `Idempotency-Key` (see [concurrency.md](concurrency.md)).
- Reads of customer data go through `assertOwnedBy` (404 for another customer's record).
- An admin write audits before and after values in the same transaction.
- A list pages by cursor (see [../infrastructure/database.md](../infrastructure/database.md)).
