# Review, HEAD (b5e6f1c "feat: add backend infrastructure"), 2026-12-04

**Reviewed by**: claude-opus-5-5 (author on the /develop builder model, not recorded)
**Scope**: 169 files, branch vs main (merge base d1d270d)
**Verdict**: Changes requested

## Summary
The change delivers all of spec 0002's infrastructure: compose, validated config, pino with request IDs, problem details, health, audit (append only trigger), cached settings, and the full outbox, relay, queue, retry and DLQ pipeline with admin editable templates. It is well built. Outbox status changes are guarded UPDATEs, rendering happens once and is stored, value escaping is careful, and integration tests run against real Postgres, Redis and Mailpit. `pnpm test` (171 tests), `typecheck`, `lint` and `format:check` all pass locally. The one Major is AC-3: emails are redacted only by key name, so a recipient address inside an SMTP error string ends up in log lines (and in `last_error`, audit metadata and the DLQ). The Minors are edge cases under restarts and backlog in the email job (a stall can trigger "last attempt" early, and a requeued row can be sent twice), a few resilience gaps, and one AC-11 test that does not prove what its name says.

## Major

### 🟠 Email addresses from SMTP errors reach logs, audit metadata and the DLQ, `packages/server-core/src/modules/notifications/jobs/email-delivery.service.ts:76`
**Status**: fixed (`scrubEmails` applied in `recordFailure` and the queue worker `failed` log, plus a pino `logMethod` backstop; D-19; tests in `email-pipeline.int.test.ts`, `scrub.test.ts`, `logger-options.test.ts`)
**Problem**: Redaction (`logging/logger-options.ts:11-29`) matches property keys only, and the code relies on never putting an email into a message string. But `error.message` from Nodemailer includes the SMTP server's reply. For a rejected recipient it reads `Can't send mail - all recipients were rejected: 550 5.1.1 <user@domain>: Recipient address rejected` (nodemailer `_formatError` appends `response`). That string is logged as plain text in `email-delivery.service.ts:110-112`, by `queue/worker-runner.service.ts:79-84` (`failed` handler), stored in `email_outbox.last_error` (`:78`, `:82`), written into audit metadata `error` (`:89`) and into the `email-dlq` entry (`:94-99`). The DLQ test asserts the entry "carries no email content" only for the simulated failure, which has no address in it.
**Why it matters**: AC-3 says emails are redacted in logs, and the constraint says no secrets in logs or audit metadata. Bad addresses are a normal production event (magic links to typo'd emails in spec 3), so this path will run, and audit rows are append only, so a leaked address cannot be removed later.
**Suggested fix**: Sanitise the error message once, where it is captured (`recordFailure`, and the worker `failed` log): replace anything email shaped (and `<...@...>`) with `[email]` before slicing to 500 characters. Optionally add a pino `formatters.log`/`hooks.logMethod` that scrubs email patterns from `msg` as a backstop. Add a test with a transport error whose message contains an address and assert it appears in none of logs, `last_error`, audit and DLQ.

## Minor

### 🟡 After a stall, the job can be marked `failed` before its last real attempt, `packages/server-core/src/modules/notifications/jobs/email.processor.ts:21`
**Status**: fixed (`attemptsMade + 1 >= attempts`; unit test `email.processor.test.ts`)
**Problem**: `isLastAttempt = job.attemptsStarted >= attempts`. In BullMQ 6, `attemptsStarted` (`ats`) is incremented every time a job becomes active, including when a stalled job is picked up again (`prepareJobForProcessing.lua`). A stall does not increment `attemptsMade`. So after one stall (a killed worker, which is the AC-11 scenario), attempt 4 already counts as the last one. The row is marked `failed`, audited and dead lettered, while BullMQ still retries. That retry then hits a non `queued` row and is skipped.
**Why it matters**: the email ends `failed` with fewer attempts than configured, and a DLQ alert fires, exactly in the restart scenario the spec calls out. An admin retry can recover it, but it is avoidable noise.
**Suggested fix**: use `job.attemptsMade + 1 >= attempts`. That counts failures only, which is what BullMQ itself uses to decide whether to retry.

### 🟡 A requeued row can be sent twice, and a lost `markSent` is reported as sent, `packages/server-core/src/modules/notifications/outbox.repository.ts:55` and `jobs/email-delivery.service.ts:58-68`
**Status**: fixed (`markSent` accepts `queued` or `pending` and warns when it still misses, `startAttempt` refreshes `queued_at`; the optional job-exists check was not added; tests in `email-pipeline.int.test.ts`)
**Problem**: `requeueStuck` judges a row only by `queued_at` from when the relay first queued it. It does not check whether the job still exists or is active, and attempts never refresh `queued_at`. With a backlog longer than 5 minutes, a row can be flipped to `pending` while its job is mid SMTP send. If `claimPending` does not reclaim it in the same pass (more than 100 pending rows, or another relay grabs it), the active job's `markSent` (guarded on `queued`) returns false. `deliver` ignores that, logs "sent" and returns `'sent'`, with no audit row. The completed job is then removed, the relay queues the row again under the same `jobId`, and the email goes out a second time.
**Why it matters**: the spec allows a duplicate only for a crash between SMTP send and `markSent`. Here a duplicate happens with no crash, under load, and the row's history loses the first send.
**Suggested fix**: let `markSent` accept `status in ('queued','pending')`, since `sent` is final and only `failed` should block it, and log a warning when it still returns false. Refresh `queued_at` in `startAttempt` so the stuck timeout measures inactivity, not age. Optionally, skip requeueing a row whose job is still in the queue (`queue.getJob(id)`).

### 🟡 Rate limiting keys on the load balancer's IP in a multi instance deployment, `packages/server-core/src/bootstrap.ts:29-37`
**Status**: fixed (`TRUST_PROXY` config, `trust proxy` in `configureApi`, default off; D-17; config and HTTP tests)
**Problem**: `ThrottlerGuard` tracks by `req.ip`. `configureApi` never sets Express `trust proxy`, so behind any proxy or load balancer every client shares one bucket (600 requests per minute for all users together).
**Why it matters**: the spec targets several instances behind a balancer. Once spec 3 adds strict limits on magic links and checkout lookup, one busy user would block everyone.
**Suggested fix**: add a `TRUST_PROXY` env value (hop count or CIDR list) to the config schema and apply `app.set('trust proxy', ...)` in `configureApi`. Log the choice in `decisions.md`.

### 🟡 Postgres pool has no connection or statement timeouts, `packages/server-core/src/modules/database/client.ts:6-8`
**Status**: fixed (5 s connection, 30 s statement, 60 s idle in transaction timeouts; D-18; test in `transactions-and-audit.int.test.ts`)
**Problem**: `new Pool({ connectionString, max })` keeps pg's defaults: `connectionTimeoutMillis: 0` (wait forever for a client) and no `statement_timeout` or `query_timeout`. Redis got `commandTimeout: 2000`, but Postgres got nothing. The readiness probe wraps its call in a 2 s race, but the underlying acquire stays queued. Every probe during a hang adds another waiter.
**Why it matters**: "survives temporary failures": if Postgres hangs (failover, network blackhole) rather than refusing, requests and email jobs hang until the TCP timeout, and the pool's wait queue grows without bound.
**Suggested fix**: set `connectionTimeoutMillis` (about 5 s) and a `statement_timeout` or `query_timeout` (about 15-30 s) on the pool. Optionally add `idle_in_transaction_session_timeout`.

### 🟡 Settings cache can be filled from inside a caller's transaction, `packages/server-core/src/modules/settings/settings.service.ts:45` and `:85-86`
**Status**: fixed (cache loads through the pool, `TransactionRunner.afterCommit` drops it after the outermost commit, a generation counter stops an older load refilling it; D-13 updated; tests in `settings.int.test.ts` and `transactions-and-audit.int.test.ts`)
**Problem**: `load()` reads through `SettingsRepository.findAll()`, which uses `database.db`, so it reads on the open transaction when the first reader is inside `TransactionRunner.run`. The shared `loading` promise and the 5 s cache then hand that snapshot to every other caller of the process. That snapshot can include the transaction's own uncommitted writes, for example a spec 7 admin flow that updates and re-reads inside one transaction and then rolls back. Also, `update()` clears the cache before an outer transaction commits when it is nested, so a concurrent reader can re-cache the old value.
**Why it matters**: the process can serve a rolled back setting value for up to 5 s, and a failed statement in the caller's transaction makes the shared load fail for unrelated readers.
**Suggested fix**: have the cache load always read through the pool, not the current transaction (a repository method that uses `DatabaseService.root`), and drop the cache after the outermost commit.

### 🟡 AC-11 "killed mid job and restarted" is not exercised, and one test claims more than it proves, `packages/server-core/src/integration/email-pipeline.int.test.ts:464-478`
**Status**: fixed (test rewritten: the email consumer is closed, a relay only worker queues the job, a restarted worker sends it; killing a worker mid send with a blocked transport was not added, the stall case is covered by the processor unit test)
**Problem**: `does not lose a job added while no worker runs: the next worker sends it`. The existing worker sends the email (`waitForStatus(... 'sent')`) before the "restarted" worker is even created, so the new worker does nothing and the test asserts only that one email arrived. The stuck row path is proven only by setting `queued_at` back by hand (`:432-447`). That is a fair proxy for the relay logic, but nothing closes a worker during a job and starts another.
**Why it matters**: the test name will be read as proof of AC-11, and the stall interaction above (`attemptsStarted`) is exactly what a real kill test would have caught.
**Suggested fix**: rename the test, or rewrite it: add a job while no `email` consumer runs (start the worker with `WORKER_QUEUES=outbox-relay`, run the relay, close it), then start a full worker and assert the email is sent. Ideally also kill a worker during a slow send (a transport stub that blocks), start a new one, and assert the row ends `sent`.

## Nits
- ⚪ `packages/server-core/src/modules/notifications/notifications.module.ts:12`: the Nest module exports `OutboxRepository` (only the `jobs` submodule needs it), and `notifications/index.ts:26-33` exports `EmailDeliveryService`, `OutboxRelayService` and `EMAIL_JOB_OPTIONS` mainly for tests. That widens the public surface that AGENTS.md keeps small. **Status**: skipped (the jobs submodule needs `OutboxRepository`, and the tests need the service exports; narrowing is a refactor with no behavior gain)
- ⚪ `packages/server-core/src/modules/notifications/jobs/email-delivery.service.ts:101-103`: `email-dlq` entries are never removed, and Redis runs `noeviction`. A trim (`removeOnComplete` does not apply because nothing consumes the queue, so cap it with a periodic `clean`) keeps it bounded. **Status**: skipped (a retention period for the dead letter queue is a product choice and needs a periodic clean job)
- ⚪ `packages/server-core/src/modules/notifications/jobs/email.processor.ts:16-28`: a permanent SMTP error (`err.permanent`, 5xx) is still retried 5 times. Throwing BullMQ's `UnrecoverableError` would fail fast. **Status**: skipped (the spec says 5 retries, and failing fast on permanent errors changes the retry behavior)
- ⚪ `packages/shared/src/problem.ts:4-18`: `ERROR_CODES` is not enforced anywhere (`DomainError.code` is `string`, the schema's `code` is `z.string()`), and `TEMPLATE_INVALID` is unused. **Status**: skipped (typing `DomainError.code` is a cross package refactor)
- ⚪ `packages/server-core/src/modules/errors/problem-details.filter.ts:101-104`: any thrown object with a numeric 4xx `status` (an HTTP client error from a future provider call, for example) becomes that 4xx for the caller instead of a 500. Consider checking `type`/`expose` as body parser errors set them. **Status**: fixed (a 4xx status counts only with `expose: true`, as body parser errors set it; test in `http.int.test.ts`)
- ⚪ `packages/server-core/src/modules/settings/settings.service.ts:85`: a failed reload throws on every call, although the last known values could be served (logged) until the database answers. **Status**: fixed (last known values are served and logged when a reload fails; unit test `settings.service.test.ts`)
- ⚪ `packages/server-core/src/cli/migrate.ts:12` and `reset.ts:23`: the migrations folder is resolved from `process.cwd()`, so the scripts work only through the pnpm filter. `import.meta.dirname` would remove that dependence. **Status**: skipped (the package runs under `tsx` as CommonJS where `import.meta.dirname` is not reliable, and the documented pnpm scripts always set the cwd)
- ⚪ `x-request-id` is not set on CORS preflight responses (CORS ends `OPTIONS` before Nest middleware). This is fine for AC-3 as written, worth knowing. **Status**: skipped (informational, nothing to change)

## Strengths
- Every outbox transition is a guarded UPDATE (`WHERE status = ...`). The relay claims with `FOR UPDATE SKIP LOCKED` in a single statement, `jobId = outbox id` dedupes re-adds, and a failed `addBulk` reverts the claim. Redis really is a rebuildable to do list.
- Render once is done right: `storeRendering` is guarded on `rendered_at is null`, a concurrent attempt re-reads the stored copy, and the test proves that a template edit after the first attempt does not change a retried email.
- Email value escaping is thorough: all ASCII punctuation is backslash escaped, leading indentation is stripped, substitution happens in one pass, and raw HTML is off with a strict sanitizer afterwards. Unit tests cover HTML, Markdown, `javascript:` links, nested placeholders and header injection.
- The test infrastructure is strong. Testcontainers start once per run across three Vitest projects, each file gets a copy of a migrated template database and its own Redis number, the `db:*` scripts run as real processes, and the startup tests run the compiled app as a separate process to prove the exit code.
- The audit log blocks UPDATE, DELETE and TRUNCATE with triggers, and the transaction tests cover rollback, commit, nesting and isolation from concurrent work.

## Test coverage
The ACs map well to tests: AC-1 and AC-6 (`database-scripts.int.test.ts`, real scripts, row counts, admin edits kept, reset), AC-2 (config unit tests plus `startup.test.ts` in both apps), AC-3 (request ID reuse and replacement, log lines with the ID, job log lines with the originating ID, JSON vs pretty, key based redaction), AC-4 (zod 400 with field paths, domain error, 500 without leak, bad JSON, 413), AC-5 (200 and 503 naming each dependency), AC-7 (bounds, audit, 15 s pickup with a faked clock), AC-8 (rollback, commit, nesting, trigger, list order), AC-9 (Mailpit delivery, rollback sends nothing, retry to DLQ and `failed`, retry back to `sent`, no double send), AC-10 (seeded templates, escaping, undeclared and dropped variables, render once), AC-12 (all of the above under `pnpm test`, and CI runs it on ubuntu with Docker).

Gaps:
- No test for an error message that carries an email (the Major).
- No real kill or restart of a worker during a job, and no stalled job case (AC-11).
- No test of the requeue path while a job is still active or waiting.
- Exponential backoff is asserted only as configuration (unit test), not as observed timing. That is acceptable.
- The AC-1 compose file itself (AOF, `noeviction`) is mirrored by the Testcontainers command but not tested. `/check verify` should confirm it with `docker compose up` (and AC-13).
