# fena-test-task

A pnpm monorepo for a modular monolith: an HTTP API, a background worker and a React web app.

```
apps/api            NestJS HTTP shell (bootstrap only)
apps/worker         NestJS application context, no HTTP port (bootstrap only)
apps/web            React, Vite, Tailwind, shadcn/ui, Feature-Sliced Design
packages/server-core  every backend module, shared by api and worker
packages/shared     zod schemas and helpers used by frontend and backend
tools/lint-tests    tests that prove the import and FSD rules fire
tools/e2e           the Playwright journey (browse, check out, pay, see the order paid)
```

Internal packages are consumed as TypeScript source. The backend apps compile them with SWC into
their own `dist`, so there is no build order between packages.

## Requirements

Node 24 (see `.nvmrc`) and pnpm 10 (`corepack enable` picks the pinned version). Docker runs Postgres, Redis and Mailpit locally and is also what the integration tests use (Testcontainers).

## Setup

```bash
pnpm install        # install everything and set up the git hooks
pnpm run setup      # copy every .env.example to .env, start Postgres, Redis and Mailpit, migrate, seed
pnpm dev            # api on :3000, worker, web on :5173
```

Use `pnpm run setup`, not `pnpm setup`: `pnpm setup` is a built-in pnpm command (it edits your shell profile) and wins over a script of the same name.

Each process has its own env file beside it: `apps/api/.env.example`, `apps/worker/.env.example`, `apps/web/.env.example` and `packages/server-core/.env.example` (the database scripts). `pnpm setup:env` copies each to `.env` only when that `.env` does not exist yet, so it is safe to run again. A leftover `.env` in the repo root from before is no longer read and can be deleted.

## Commands

| Command           | What it does                                                                                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`    | Install everything and set up the git hooks                                                                                            |
| `pnpm run setup`  | `setup:env`, then `infra:up`, `db:migrate` and `db:seed`                                                                               |
| `pnpm setup:env`  | Copy each `.env.example` to `.env` beside it, only where that `.env` is missing                                                        |
| `pnpm infra:up`   | Start Postgres, Redis and Mailpit and wait until healthy (inbox on http://localhost:8025)                                              |
| `pnpm infra:down` | Stop them; the data is kept                                                                                                            |
| `pnpm infra:logs` | Follow their logs                                                                                                                      |
| `pnpm db:migrate` | Apply the SQL migrations (run `pnpm setup:env` first)                                                                                  |
| `pnpm db:seed`    | Seed the admin, customers, coupons, products, settings and email templates (safe to repeat)                                            |
| `pnpm db:reset`   | Drop everything, migrate and seed again                                                                                                |
| `pnpm dev`        | Start api (port 3000), worker and web (port 5173); backend restarts on edits                                                           |
| `pnpm build`      | Build api, worker and web                                                                                                              |
| `pnpm test`       | Run every Vitest project                                                                                                               |
| `pnpm e2e`        | Playwright journey in a headless browser (starts compose, its own database, api, worker, web)                                          |
| `pnpm e2e:headed` | The same in a visible window, slowed down so you can watch (`pnpm --filter @fena-test-task/e2e exec playwright install chromium` once) |
| `pnpm lint`       | ESLint (with import boundaries) and Steiger (FSD)                                                                                      |
| `pnpm typecheck`  | Type check every workspace                                                                                                             |
| `pnpm format`     | Format with Prettier (`pnpm format:check` only checks)                                                                                 |

After the rename from `fena` to `fena-test-task`, run `docker compose -p fena down` once to stop the old containers (volumes are kept, remove them with `-v` if you do not need the old data), then `pnpm run setup`. The database, its user and the volumes are new and empty.

Finer scripts live in the workspace that owns them, for example `pnpm --filter @fena-test-task/server-core db:seed:products`, `db:generate` and `email:test`, or `pnpm --filter @fena-test-task/web lint:fsd` (listed in each workspace's `AGENTS.md`).

Run a built backend app with `pnpm --filter @fena-test-task/api start` or `@fena-test-task/worker` (each reads the `.env` of its own folder).

## Rules that are enforced

- Modules in `packages/server-core/src/modules/*` import each other only through `index.ts`.
- `packages/server-core` and `packages/shared` never import from `apps/`; `shared` imports nothing else.
- Backend apps import `@fena-test-task/server-core` and `@fena-test-task/shared` through their public entry only, and never each other.
- The web app imports `@fena-test-task/shared` only, and follows FSD layer rules.
- Commits use conventional commit messages (commitlint). The pre-commit hook formats and lints staged files.
