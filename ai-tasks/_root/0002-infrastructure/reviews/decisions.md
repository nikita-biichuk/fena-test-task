### D-1 Library versions
Chosen: `drizzle-orm` 0.45.4 and `drizzle-kit` 0.31.11 (the stable line), `ioredis` 5.11.1, `bullmq` 6.7.12, `nestjs-pino` 5.3.2 with `pino` 10.4.0, `nodemailer` 10.6.3, `@nestjs/throttler` 6.8.0, `markdown-it` 15 with `sanitize-html` 2, `tsx` 4, `testcontainers` 12. All sit in the pnpm catalog.
Alternative: `drizzle-orm` 1.0 release candidate, `ioredis` 6.
Why: the 1.0 line is still a release candidate, and `ioredis` 5 is what BullMQ and `nestjs-pino` documentation target. Both are a version bump away once they settle.
By: develop

### D-2 Infrastructure is split into small modules, not one big platform module
Chosen: `config`, `logging`, `database`, `redis`, `errors`, `security`, `health`, `queue`, `audit`, `settings`, `notifications`, `customers`, `catalog`, each under `modules/<name>/` with its own `index.ts`. `config`, `logging`, `database`, `redis` and `queue` are global Nest modules. `ApiModule` loads the HTTP ones, `WorkerModule` loads only what jobs need (no Redis client, no filter, no controllers).
Alternative: one `platform` module holding everything.
Why: the lint boundaries work per module folder, a module can own its own tables and seed, and the worker does not carry HTTP code. Global modules keep service signatures free of wiring.
By: develop

### D-3 The scaffold's placeholder `status` module is removed
Chosen: deleted `modules/status`, its keep alive timer and its DI test. The three lint fixtures that imported it now use `audit`.
Alternative: keep `status` as a second health route.
Why: spec 1 said spec 2 replaces the timer with real processors, and `GET /` is replaced by `/api/health/*`. The DI by class type check is now covered by every integration test, which would fail without decorator metadata.
By: develop

### D-4 Scripts run with `tsx` and stay Nest free
Chosen: `db:migrate`, `db:seed`, `db:reset` and `email:test` are `tsx` scripts in `server-core/src/cli`. Seeds are plain functions of a `Database`, exported from each module's `index.ts`. `enqueueEmail(db, input)` is a plain function too, and `OutboxService.enqueue` calls it. `scripts/backend.mjs` does not compile `src/cli`, `src/testing` or `src/integration` into the apps.
Alternative: build the CLI with SWC and run it from `dist`, or boot a Nest application context in each script.
Why: `tsx` is one small dev dependency and needs no build. It drops decorator metadata, so scripts cannot use Nest DI, and keeping them plain also makes them fast.
By: develop

### D-5 One migration history in `server-core/drizzle`, text columns with CHECK constraints
Chosen: `drizzle.config.ts` reads `src/modules/*/*.schema.ts`, so each module owns its tables but there is one ordered history. The append only trigger on `audit_logs` is a custom SQL migration (`0001_audit_append_only.sql`) that also blocks TRUNCATE. Enumerations are `text` with `CHECK (... in (...))` built from the shared constants. Customer emails are stored lower case with a CHECK, so one plain unique constraint is case insensitive. The brief's `priceList` is two nullable columns.
Alternative: Postgres enum types, a unique index on `lower(email)`, a jsonb price list.
Why: enum types are painful to change in later specs (new actions, categories). A plain unique constraint works with `ON CONFLICT`. Nullable price columns keep "no price in this currency" a simple `IS NULL`.
By: develop

### D-6 Seeds keep runtime state of existing rows
Chosen: re-seeding customers updates name, country and currency only, and re-seeding products updates description, category, prices and `allowSellingWhenOutOfStock` only. Order counters and `in_stock` are never reset. Settings and templates are insert only, as the spec says.
Alternative: reset every column on each seed.
Why: `pnpm db:seed` is meant to be safe to repeat; rewinding stock that orders reserved, or counters, would be a surprise. `pnpm db:reset` is the full reset.
By: develop

### D-7 Relay, queues and the dead letter queue
Chosen: three BullMQ queues, `email`, `email-dlq` and `outbox-relay`. The relay is a consumer of `outbox-relay` with a repeatable job every 3 seconds (a job scheduler with a fixed ID, so every worker can register it safely). `WORKER_QUEUES` accepts `all` or `email`, `outbox-relay`. The relay claims `pending` rows with `FOR UPDATE SKIP LOCKED`, marks them `queued`, and adds jobs with `jobId` equal to the outbox row ID. If adding fails the rows go back to `pending`. Rows `queued` for more than 5 minutes go back to `pending`. The email job retries 5 times with exponential backoff from 5 seconds. After the last attempt the processor marks the row `failed` (guarded UPDATE from `queued`), audits it, and adds an entry (ID, error, attempts, request ID, never the content) to `email-dlq`. Failed jobs are removed from the main queue, so a retry can add the same row ID again. A `sent` or `failed` row is skipped by the processor. The last attempt is `attemptsMade + 1 >= attempts` (failures only, so a stall does not use up a retry). Each attempt refreshes `queued_at`, so the stuck timeout measures inactivity, and `markSent` also accepts a row the relay flipped to `pending` mid send (`sent` is final, only `failed` blocks it).
Alternative: a failed job kept in the main queue as the dead letter record; the relay as a timer inside the worker process.
Why: the outbox row is the record, Redis is a rebuildable to do list. A repeatable job is shared by all workers and splits like any other queue. Job removal keeps the ID reusable.
By: develop

### D-8 Email rendering: Markdown escaping of values, then render, then sanitise
Chosen: every `{{value}}` has all ASCII punctuation backslash escaped before `markdown-it` (raw HTML off) renders the body, and the result goes through `sanitize-html` (a short tag list, only http, https and mailto links). Line breaks in a value become hard breaks. Subjects only get line breaks and control characters flattened. The plain text part is derived from the sanitised HTML. Values are substituted in one pass, so a value containing `{{other}}` is never expanded.
Alternative: substitute placeholders after rendering, or escape HTML only.
Why: a value must never become a link, heading or emphasis, and a magic link value must still work inside `[text]({{link}})`. Backslash escaping does both and is covered by tests for HTML, Markdown, `javascript:` links and header injection.
By: develop

### D-9 Template audit rows keep before and after text
Chosen: `notification.template_updated` and `notification.template_reset` store the old and new subject and Markdown body under `changes`. The audit guard forbids keys named like tokens, secrets, cookies, passwords, links and `body`, `bodyHtml`, `bodyText` at any depth, but `bodyMarkdown` is allowed.
Alternative: store only a hash and the length.
Why: spec 7 asks for template saves audited with before and after. A template holds placeholders, not customer data, so it is not an email body in the sense of the constraint.
By: develop

### D-10 Request ID: ALS, validation, and the pino mixin
Chosen: `RequestContext` (AsyncLocalStorage) holds the ID. The incoming `x-request-id` is kept only when it matches `[A-Za-z0-9._-]{8,128}`, else a UUID is generated. The ID is settled by `ensureRequestId`, called from both the pino `genReqId` and a context middleware, so the order of those two does not matter. A pino `mixin` adds `requestId` to every line. Audit rows and outbox rows copy it, the relay puts it in job data, and the worker runs each job inside it. Log requests serialise only id, method, path (no query) and status. Health probes are not logged.
Alternative: `nestjs-cls`, or only pino-http's own `req.id`.
Why: one small mechanism covers requests, jobs and audit rows with no extra dependency.
By: develop

### D-11 Rate limit storage and Origin check (a cookie request with no Origin is refused too: D-21)
Chosen: a small Redis storage for `@nestjs/throttler` (one Lua script, fixed window with a block period) that fails open when Redis errors. The default is 600 requests per minute per client, with `SkipThrottle` on health. The Origin guard only judges requests that carry an `Origin` header and change state: another origin gets 403 `ORIGIN_NOT_ALLOWED`; a request with no header (curl, tests, server to server) passes.
Alternative: `@nest-lab/throttler-storage-redis`; refusing requests with no Origin.
Why: no extra package to track, and a Redis outage must not take the API down. Browsers always send `Origin` on cross site state changing requests, which is the case CSRF cares about.
By: develop

### D-12 Problem details shape
Chosen: `type` is `urn:fena:problem:<code in kebab case>`, plus `instance` (path without query) and `requestId`. A `DomainError` may carry extra members (the readiness 503 lists each dependency). Detail of an unexpected error is a fixed sentence, the stack goes to the log only. Body parser errors (bad JSON, too large, recognised by `expose: true`) and Nest `HttpException`s use the same shape and a code from the status; any other thrown object with a 4xx status is a 500.
Alternative: `about:blank` as the type.
Why: stable, machine readable types without hosting documentation pages. Extra members are allowed by RFC 9457.
By: develop

### D-13 Settings cache is 5 seconds in memory per process
Chosen: `SettingsService` reads the whole table at most once per 5 seconds per process and drops its cache on its own writes. An invalid stored value is logged and replaced by the default. The cache loads through the pool (never a caller's open transaction), is dropped by `TransactionRunner.afterCommit` once the outermost transaction commits, and the last known values are served (and logged) when a reload fails.
Alternative: about 10 seconds as in `docs/initial-decisions.md`; Redis pub/sub invalidation.
Why: 5 seconds keeps the 15 second promise with margin, with no Redis dependency. `docs/initial-decisions.md` now says 5 seconds.
By: develop

### D-14 Tests: shared containers, a database per file, integration tests at the package root
Chosen: one Vitest global setup starts Postgres 17, Redis 7 (AOF, noeviction) and Mailpit with Testcontainers, once per run even though three projects (server-core, api, worker) call it. It migrates a template database; each test file copies it, takes its own Redis database number through a lock key, and sets `process.env` so the real config path is used. Integration tests that span modules live in `server-core/src/integration`, because module folders may not import test helpers (boundary rule). The api and worker bootstrap tests use env prepared by the global setup, and `startup.test.ts` builds the app and runs it as a separate process to prove the missing env exit code.
Alternative: a container set per project, a fake SMTP server, mocks.
Why: the spec asks for real Postgres and Redis, and Mailpit is the same inbox developers use. Copying a template database is fast and keeps files independent.
By: develop

### D-15 `process.env` is banned outside the config module by lint
Chosen: `no-restricted-syntax` on `process.env` for `apps/*/src` and `server-core/src`, except the config module, test helpers and tests. Three fixtures prove it. Scripts read env through `loadConfigFromProcess()`.
Alternative: rely on review.
Why: the constraint says no env reads outside the config code, and a rule is cheaper than a review comment.
By: develop

### D-16 Local `.env` is loaded by Node, `.env` itself is not created
Chosen: `pnpm dev`, `start` and the `tsx` scripts use `--env-file-if-exists=<repo>/.env`. `.env.example` is committed with local values, and the README tells developers to copy it. No `.env` is created for you.
Alternative: defaults for `DATABASE_URL` and `REDIS_URL` in the config schema.
Why: AC-2 wants a missing required variable to fail loudly, so those two have no defaults. Everything else has a safe local default.
By: develop

### D-17 Reverse proxy: `TRUST_PROXY`
Chosen: an optional `TRUST_PROXY` env value (a hop count, `true`/`false`, or a list of addresses or CIDRs), applied as Express `trust proxy` in `configureApi`. Unset means `false`, so a direct deployment cannot be spoofed through `X-Forwarded-For`.
Alternative: always trust one hop; derive the client from a header in the throttler only.
Why: behind a load balancer every client would otherwise share one rate limit bucket, and trusting a header by default lets a direct client dodge the limit. The operator knows the topology, so it is one explicit value.
By: develop (review r1, product choice taken as recommended)

### D-18 Postgres pool timeouts
Chosen: `connectionTimeoutMillis` 5 s, `statement_timeout` 30 s and `idle_in_transaction_session_timeout` 60 s on every pool made by `createPool` (api, worker, scripts, tests).
Alternative: only a client side `query_timeout`; no limits.
Why: a hung Postgres must fail requests and jobs fast, and the pool wait queue must not grow without bound. Server side timeouts also cancel the work in Postgres. 30 s is far above any query here (seeds and migrations run in milliseconds).
By: develop (review r1)

### D-19 Email errors are scrubbed of addresses where they are captured
Chosen: `scrubEmails` (logging module) replaces anything email shaped with `[email]` in an error message before it is stored in `last_error`, written to audit metadata or the dead letter entry, and before the queue worker logs it. A pino `logMethod` hook scrubs every string log argument as a backstop to the key based redaction.
Alternative: redact only by key; drop the SMTP reply from the stored error.
Why: Nodemailer errors include the server reply, which names the rejected recipient, and audit rows cannot be edited later. Keeping the reply text keeps the failure reason useful.
By: develop (review r1)

### D-20 The outbox stuck requeue uses the database clock
Chosen: `OutboxRepository.requeueStuck` compares `queued_at` with `now() - make_interval(secs => ...)` in SQL instead of an application side cutoff, like `findStuck` of the refunds repository.
Alternative: Keeping `new Date(Date.now() - ms)`.
Why: `queued_at` is written by Postgres, so a worker with a skewed clock would requeue rows too early (a duplicate email) or too late.
By: develop (whole app review fix)

### D-21 The Origin guard is a second layer: a cookie request with no Origin must show where it came from
Chosen: A state changing request with an `Origin` header is judged as before. One with no `Origin` and a `fena_session` cookie passes only with `Sec-Fetch-Site: same-origin` or `none`, or a `Referer` of an allowed web origin, else 403 `ORIGIN_NOT_ALLOWED`. A request with no session cookie (curl, login, server to server) still passes. This amends D-11. Integration tests that act as the web app go through `testing/http.ts` (`browserRequest`), which sends `Sec-Fetch-Site: same-origin`.
Alternative: Refusing every request with no Origin.
Why: The `SameSite=Lax` cookie stays the first defence; the check no longer adds nothing against a client that can drop `Origin`, and it cannot lock out a tool that holds no cookie.
By: develop (whole app review fix)

### D-22 Backend restructure: infrastructure split, tests out of `src`, admin by area, `admin-accounts`, shared by domain
Chosen: decided by the project owner, behavior preserving (no API, table or migration change). (1) `config`, `database`, `redis`, `queue`, `logging`, `errors`, `security`, `health` and `idempotency` moved from `src/modules/` to `src/infrastructure/`, each with its own `index.ts`; business modules stay in `src/modules/`. Lint rules: a module imports infrastructure only through an `index.ts`, infrastructure never imports `modules/`, infrastructure folders import each other only through `index.ts`. `drizzle.config.ts` reads both `src/modules/*/*.schema.ts` and `src/infrastructure/*/*.schema.ts`. (2) `src/integration/*.int.test.ts` moved to `packages/server-core/test/integration/` and `src/testing/*` to `test/helpers/`; unit tests stay next to their code. The Vitest global setup (also used by `apps/api` and `apps/worker`), tsconfig include, the `process.env` lint exemption and `scripts/backend.mjs` follow (it compiles only `src`, so `test/` never ships; `src/cli` is still excluded). A new element `server-test` has no inbound policy from `src`, so nothing under `src/` can import `test/`. (3) `modules/admin` is grouped into `orders/`, `catalog/` (customers, products), `coupons/`, `emails/`, `settings/` (settings, templates), `audit/`, `dashboard/`, `refunds/`, `queues/` and `common/`, still one Nest module and one `index.ts`. The admin refunds controller moved out of `refunds` into `admin/refunds/admin-refunds.controller.ts` and calls the exported `RefundsService`; routes and responses are unchanged. Only the roots (and tests) may import `modules/admin` (element `server-admin`). (4) `modules/admins` became `modules/admin-accounts` (`AdminAccountsModule`, `AdminAccountsService`, `AdminAccountsRepository`, `seedAdminAccounts`); the table `admins` and the `db:seed admins` name stay. (5) `packages/shared/src` is grouped into `common/`, `auth/`, `catalog/`, `orders/`, `payments/`, `refunds/`, `email/`, `audit/`, `settings/` and `admin/`; `src/index.ts` is still the single entry with the same exports. Every rule has failing and passing fixtures in `tools/lint-tests`.
Alternative: keep one flat `modules/` and a `src/testing` and `src/integration`; split `admin` into several Nest modules.
Why: infrastructure and business code had different dependency directions that a flat folder hid, test code sitting in `src` needed special cases in the build and in lint, `admin` had grown into 20 flat files plus a controller living in another module, and `admins` read as the admin area rather than the identity module.
By: develop (owner decision)

### D-23 A general rate limit on every API route, per session or address
Chosen: decided by the project owner (spec 2 constraint). Every API route except the health checks counts 300 reads (GET, HEAD) and 60 writes (every other method) per minute per client, admins included. The client is the live session when the request has one, else the IP (`request.ip`, so `TRUST_PROXY` applies); a cookie that names no live session counts as the IP, so a made up cookie buys no budget. Counters are Redis fixed windows through the existing `RateLimiter` and `RedisThrottlerStorage` (`general-read` and `general-write` rules, keys hashed), so the limit holds across instances, and a Redis failure lets the request through (the storage's existing fail open). Over the limit answers 429 problem details `RATE_LIMITED`, "Too many requests, try again in a moment.", with `Retry-After`. The numbers are constants in `infrastructure/security/general-rate-limit.ts` (`GENERAL_READ_LIMIT`, `GENERAL_WRITE_LIMIT`, `GENERAL_RATE_LIMIT_WINDOW_MS`) provided under the `GENERAL_RATE_LIMITS` token, so a test overrides them with `overrideProvider`. `GeneralRateLimitGuard` lives in the security infrastructure but is registered by the auth module, which provides the `RateLimitClientResolver` (a read only session lookup, `SessionService.identify`, that does not slide the expiry), because infrastructure never imports a module; the health controller opts out with `@SkipGeneralRateLimit()`. The stricter limits stay on top: the route throttler (`@Throttle({ default })`, the session routes) now counts only a route that sets its own limit, and no longer applies its old 600 a minute per address default to every other route, which would have charged one address for every session behind it; the `RateLimiter.consume` rules (login links, email lookup, quote, place, pay) are untouched, and an idempotent pay replay still costs no pay token (it does count as a write). Test apps lift the general limit (`TEST_GENERAL_RATE_LIMITS` in `test/helpers/app.ts`, a million a minute), because one test file sends far more than 60 writes from one address; only `general-rate-limit.int.test.ts` sets small numbers. The Playwright journey and the dev stack run the real numbers and stay far below them (a few dozen requests from one address per run).
Alternative: one more `ThrottlerGuard` throttler pair keyed by a custom tracker; raising the old default; keying the session by the unvalidated cookie value.
Why: the old default was per address and one number for everything, so a shared address could starve its users while one session could write freely from many addresses. Reusing `RateLimiter` keeps one Redis script, one fail open rule and one 429 shape. Validating the session costs one indexed read per request that carries a cookie, which is the price of not letting a client rotate fake cookies; that read is kept cheap two ways. A request with a session cookie first pays into a per address cap of ten times its limit (`general-read-address`, `general-write-address`, `GENERAL_ADDRESS_CAP_FACTOR`, Redis only), so a flood of made up cookies is refused from Redis once the address has spent the cap, and a request without a session cookie is never looked up. The answer for a cookie (a session or none, keyed by the cookie's hash) is remembered 30 seconds in the process (at most 5,000 cookies), so a repeated cookie costs one read per interval; a session that ended can keep counting as itself for that long, and a failed lookup is not remembered. A failing lookup counts the request on the address and warns at most once a minute.
By: develop (owner decision)
