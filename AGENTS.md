# fena-test-task

## Stack

- **Language / Runtime**: TypeScript 6 (strict, `noUncheckedIndexedAccess`), Node 24 LTS
- **Framework**: NestJS 11 modular monolith (api + worker), React 19 + Vite SPA (FSD)
- **Key dependencies**: zod 4 + `nestjs-zod` (contracts), PostgreSQL + Drizzle ORM, Redis + BullMQ, pino (`nestjs-pino`), Nodemailer, Tailwind + shadcn/ui, TanStack Query
- **Package manager**: pnpm 10 workspaces, shared versions in the `catalog:` of `pnpm-workspace.yaml`
- **Tooling**: ESLint flat config (+ `eslint-plugin-boundaries`), Steiger (FSD), Prettier, Vitest + Supertest, husky + lint-staged + commitlint, GitHub Actions

## Build approach

One spec per task in `ai-tasks/_root/` (0001 scaffold to 0008 polish). Each is built from its spec, checked, tidied and merged before the next starts.

## Commands

```bash
pnpm install                 # install, sets up git hooks
pnpm bootstrap               # setup:env, infra:up, db:migrate, db:seed (named `bootstrap` because `pnpm setup` is a pnpm built-in that edits your shell profile)
pnpm setup:env               # copy each .env.example to .env beside it, only where that .env is missing (never overwrites)
pnpm infra:up                # scripts/infra-up.mjs: starts Docker Desktop if it is down, then docker compose up -d --wait: Postgres, Redis (AOF, noeviction), Mailpit (inbox :8025)
pnpm infra:down              # stop them, data kept (a volume is only removed by docker compose down -v)
pnpm infra:logs              # follow the logs of all three
pnpm db:migrate              # apply SQL migrations (apps never migrate on startup, but the api and the worker refuse to start while one is missing)
pnpm db:seed                 # re-runnable
pnpm db:reset                # drop, migrate, seed (refuses NODE_ENV=production)
pnpm dev                     # setup:env, infra:up and db:migrate first, then api :8888 (/api), worker, web :3000 (calls the api at `VITE_API_URL` with credentials, no proxy)
pnpm build
pnpm test                    # every Vitest project; integration tests start containers, Docker must be running
pnpm e2e                     # the Playwright journeys, headless, without the `@slow` expiry one; starts compose, its own database, api, worker and web
pnpm e2e:full                # every journey headless, including the expiry one (waits about a minute)
pnpm e2e:headed              # every journey in a visible browser, one worker, slowMo 400 ms, to watch the app (browser: playwright install chromium, once)
pnpm e2e:ui                  # Playwright UI mode (headless project)
pnpm lint                    # ESLint + Steiger
pnpm typecheck
pnpm format                  # pnpm format:check in CI
```

The root keeps only these scripts. Finer ones live in the workspace that owns them and are listed in its `AGENTS.md` (`pnpm --filter <name> <script>`): `db:seed:<name>`, `db:generate`, `email:test` in `packages/server-core`, `lint:fsd` in `apps/web`.

Env: one `.env.example` per process, beside it (`apps/api`, `apps/worker`, `apps/web`, `packages/server-core` for the database scripts); each process loads only its own `.env` (`--env-file-if-exists=.env` relative to its package) and validates only the variables it reads. There is no root `.env` (a leftover one is not read). Never read or edit a `.env` in an agent session; edit the `.env.example`.

Every change passes `format:check`, `lint`, `typecheck`, `test` and `build` (CI runs all five), and `pnpm e2e` when it touches a user flow (CI runs it as a separate `e2e` job).

## Specs

Stored in `ai-tasks/_root/`, one folder per task: `ai-tasks/_root/NNNN-title/spec.md`.

## Rules

- Backend code in `packages/server-core/src/` is split in two: `infrastructure/<name>/` (config, database, redis, queue, logging, errors, security, health, idempotency: technical plumbing, no business rules) and `modules/<name>/` (business modules, one bounded context each). Every folder has an `index.ts` that is its only import surface: a module imports another module or an infrastructure folder only through it, infrastructure folders import each other only through it, and infrastructure never imports `modules/` (lint enforced). Nothing but the roots imports `modules/admin`. The apps import only `@fena-test-task/server-core`. `apps/api` and `apps/worker` hold bootstrap code only.
- A module never reaches into another module's repository or tables. It calls the other module's exported service and refers to its records by ID.
- Business rules (pricing, VAT, state transitions) live in the module's `domain/` as pure TypeScript with no Nest or Drizzle imports, and are unit tested. Services orchestrate use cases; repositories only run queries.
- Money is integer minor units, never floats. Value objects are immutable and validated when created.
- Contracts (zod schemas and their types) are defined once in `packages/shared` and never redefined in api or web. `packages/shared` imports no Node, Nest or React.
- Services throw typed domain errors; one exception filter maps them to the single HTTP error shape. No ad hoc error responses in controllers.
- Named exports only. Default exports only where a tool requires one (config files).
- Every export of a module `index.ts` and `server-core/src/index.ts` has a one line JSDoc. `shared/src/index.ts` re-exports each area file (`export * from './orders/order'`), and the one line JSDoc sits on the definition there.
- Comments explain why (a reason, a trade off, a gotcha, a security note) and nothing else: no comment that restates a name or the next lines, no history, no spec or decision number in code (those stay in `AGENTS.md` and `ai-tasks/`). No file over 250 lines of code (ESLint `max-lines`, blank lines and comments not counted, tests and the shadcn files excepted), and no function over 40 lines unless splitting it hurts reading.
- UI meets WCAG AA: labelled controls, visible focus, full keyboard use, AA contrast.
- No `any`. `verbatimModuleSyntax` stays off: type only imports of injected classes break Nest DI.
- Tests: Vitest unit tests for `domain/` and helpers, integration tests through Supertest against real Postgres, Redis and Mailpit (Testcontainers, Docker is the only requirement, same in CI).
- Config is read from the environment once, validated by zod in `infrastructure/config` (one schema per process: api, worker, database scripts), and injected as `AppConfig` (what api and worker share), `ApiConfig` or `WorkerConfig`. No `process.env` anywhere else in backend code (lint enforced), except `*.test.ts` and `packages/server-core/test/`, which set it on purpose. Application code under `src/` never imports `test/` (lint enforced).
- One transaction spans modules through `TransactionRunner.run`; repositories query through `DatabaseService.db`, which is the open transaction. Audit rows and outbox rows are written inside it. Business code never talks to SMTP: it calls `OutboxService.enqueue`.
- Auth is magic link only: customer routes use `CustomerGuard`, admin routes `AdminGuard` (from the `auth` module), and every customer read goes through `assertOwnedBy` (a record of another customer is a 404). Sessions are Postgres rows behind the `fena-test-task-session` cookie; never store a session ID unhashed; a login token is stored only as a hash, except the raw link on its unsent or failed `email_outbox` row, which is scrubbed once sent (D-11).
- Accounts are `active`, `suspended` or `deleted`. Suspending ends every session in the same transaction; a suspended customer cannot quote, place or pay (403 `ACCOUNT_SUSPENDED`) and a login request for it is answered like any other and queues a notice, not a link. Deleting anonymises (personal data goes, orders, payments, refunds and amounts stay), is refused 409 while an order waits for payment or a refund is open, and takes the order locks before the customer lock. Details in `packages/server-core/AGENTS.md`.
- Payment status changes only through guarded updates on `pending`: pay locks the order row for the whole call, expiry waits for it, so exactly one wins; pay refuses an order past its deadline (database clock) and expires it itself. Pay, refund request and order placement need an `Idempotency-Key` (claimed first, stored in Postgres for 24 hours per endpoint and resource). Details in `packages/server-core/AGENTS.md`.
- Refund status changes only through guarded updates on the statuses a transition may start from, and an order has at most one refund that is not `rejected` (a partial unique index). The admin's simulated outcome is stored on the refund row in the update that moves it to `processing`, and the worker job reads it from there, and the sweeper only puts a stuck refund back on the queue. Details in `packages/server-core/AGENTS.md`.
- Money is integer minor units and only the server prices an order: discount before VAT, each line rounded half up, snapshots on the order, products locked in ascending ID order (`packages/server-core/AGENTS.md`).
- Every admin route is under `/api/admin`, lives in a controller of `modules/admin` (grouped by area), behind `AdminGuard`, calls module services, and audits each write with before and after values in the same transaction (spec 7). Bull Board is mounted at `/api/admin/queues` behind the same guard.
- Every API route is under `/api`. Every failure is `application/problem+json` with a stable `code`; throw the typed errors of the `errors` infrastructure folder.
- Every list pages by cursor (keyset), never by page number or offset: `?cursor=&limit=` (limit 1 to 100, default 20) on top of the sort and filters, answered as `{ items, nextCursor, prevCursor }` (`null` at either end), no totals. The contract is in `packages/shared` (`common/paging.ts`), the SQL is `keysetPage` in `infrastructure/database`, each sort has a composite `(sort column, id)` index, `cursor=last` asks for the last page of the same list, sort and filters, and a cursor of another sort or filter, or a bad one, is 400 `INVALID_CURSOR`. Details in `packages/server-core/AGENTS.md`.
- Every API route except the health checks has a general rate limit of 300 reads and 60 writes a minute per client (the session, else the IP), admins included, on top of the stricter per route limits; over it is 429 with `Retry-After`. Details in `packages/server-core/AGENTS.md`.

## Git

- integration: on
- branch prefix: `feat/` (no spec number in the branch name)
- commit: per-milestone, conventional subject plus a short 1 to 3 line body saying what changed and why, no AI co-author trailer. Example:
  `fix: send refund emails to the address on the order` / blank line / `Confirmation and refund emails picked recipients differently and refunds skipped silently when the customer row was missing. Both now use the order's email snapshot.`

## Agent skills

- [vitest](.agents/skills/vitest/): `antfu/skills`, tests, mocking, config

User level skills that also apply: `clean-code` (`sickn33/agentic-awesome-skills`; repo conventions win). Declined: vercel-react-best-practices, vite, pnpm, redis-core, redis-connections.

- [supabase-postgres-best-practices](.agents/skills/supabase-postgres-best-practices/): `supabase/agent-skills`, Postgres schema, indexes, locking

Area skills are listed in each workspace's `AGENTS.md`. MCP servers: GitHub (recommended), TanStack docs (recommended), Redis (recommended), Postgres (recommended).

## Context files

- [ai-tasks/docs/README.md](ai-tasks/docs/README.md): how the app works, one folder per module (flows, invariants, key files); read the folder for the area you change, and update it in the same change when behaviour changes
- [apps/api/AGENTS.md](apps/api/AGENTS.md): HTTP bootstrap shell
- [apps/worker/AGENTS.md](apps/worker/AGENTS.md): worker bootstrap shell, no HTTP port
- [apps/web/AGENTS.md](apps/web/AGENTS.md): React SPA, FSD segments and data fetching rules
- [packages/server-core/AGENTS.md](packages/server-core/AGENTS.md): every backend module, module layout
- [packages/shared/AGENTS.md](packages/shared/AGENTS.md): contracts and helpers for both sides
- [tools/lint-tests/AGENTS.md](tools/lint-tests/AGENTS.md): proofs that the import and FSD rules fire
- [tools/e2e/AGENTS.md](tools/e2e/AGENTS.md): the Playwright journeys and the stack they start

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
