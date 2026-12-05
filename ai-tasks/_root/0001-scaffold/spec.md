# 0001. Project scaffold

**Date**: 2026-12-04
**Status**: Accepted

## Summary

This sets up the empty monorepo every later spec builds on: the API, the worker, the web app and two shared packages, with linting, formatting, tests and CI all working. It holds no business logic, no database and no Redis. When it is done, you can clone the repo, run one command and see all three apps start, and the lint rules that protect module and layer boundaries are proven to work.

## Outcome

A pnpm monorepo where `apps/api` (NestJS HTTP server), `apps/worker` (NestJS without HTTP) and `apps/web` (React SPA) start together in dev and build for production. Backend modules live in `packages/server-core` and both backend apps are thin shells around it. `packages/shared` holds code that frontend and backend both use. Lint, format, typecheck, test and build pass locally and in CI, and commits follow conventional commit messages.

## Acceptance criteria

- **AC-1**: On a fresh clone with the pinned Node version, `pnpm install --frozen-lockfile` succeeds, and AC-2 then passes without any extra setup step. (`verify`)
- **AC-2**: From the repo root, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` each exit with code 0. `pnpm lint` runs both ESLint and Steiger, and the scaffold is clean under both. (`test`)
- **AC-3**: `pnpm dev` starts api, worker and web together. The API answers `GET /` with status 200. The worker logs one line saying it started, listens on no port, and is still running 60 seconds later. The web dev server answers with status 200 and the React app mounts in a browser. (`verify`)
- **AC-4**: The built API and worker start from their build output with plain `node`, and each exits with code 0 within 10 seconds of receiving SIGTERM. (`verify`)
- **AC-5**: While `pnpm dev` runs, saving a change to a file in `packages/server-core` restarts both the API and the worker, and the change is visible (for example in the `GET /` response or the worker start line). (`verify`)
- **AC-6**: An automated test proves Nest dependency injection by class type works under the project's compile and test setup: a controller receives a service through its constructor without an explicit injection token, and a request returns a value produced by that service. (`test`)
- **AC-7**: In the web app, `/` shows the storefront layout, `/admin` shows a visibly different admin layout, and any unknown path shows a not found page. At least one shadcn/ui component renders. At 375px width the pages have no horizontal scroll. (`verify`)
- **AC-8**: Import rules fail lint when broken and pass when followed, proven by automated tests that use the repo's real lint config. Each rule below has a failing case and, where it names an allowed import, a passing case:
  - a `server-core` module importing another module's internal file fails; importing that module's `index.ts` passes;
  - a `server-core` module importing `packages/shared` passes;
  - `packages/server-core` importing anything under `apps/` fails;
  - `apps/api` and `apps/worker` importing each other fails;
  - `apps/api` or `apps/worker` importing a `server-core` internal path fails; importing its public entry passes;
  - `apps/web` importing `packages/server-core` or any backend app fails; importing `packages/shared` passes;
  - `packages/shared` importing any app or `packages/server-core` fails. (`test`)
- **AC-9**: FSD rules fail Steiger when broken, proven by an automated test: a lower layer importing a higher one (for example `entities` importing `features`) fails, and a slice importing another slice on the same layer fails. (`test`)
- **AC-10**: The fixtures that deliberately break lint rules are not picked up by the normal `pnpm lint` run. (`test`)
- **AC-11**: Every workspace has at least one Vitest test that runs under `pnpm test`. The API test calls `GET /` through Supertest. (`test`)
- **AC-12**: A commit with the message `update stuff` is rejected by the commit-msg hook, and `chore: update stuff` is accepted. The pre-commit hook formats and lints only the staged files. (`verify`)
- **AC-13**: A GitHub Actions workflow runs on push and on pull request, reads the Node version from `.nvmrc`, runs install, format check, lint, typecheck, test and build, and fails the run when any step fails. (`verify`)

## Constraints

- The project is named `fena-test-task` everywhere it is named (compose project, package scope, app name, cookie and URN prefixes); identifiers that cannot hold a hyphen (Postgres database and user) use `fena_test_task`.
- Node 24 LTS and pnpm 10 are pinned in `package.json` (`engines` and `packageManager`) and `.nvmrc`.
- TypeScript runs with `strict` and `noUncheckedIndexedAccess` in every workspace, extending one shared base config. `verbatimModuleSyntax` stays off, because type only imports of injected classes break Nest dependency injection.
- `apps/api` and `apps/worker` contain only bootstrap code (startup, shutdown, loading their root module). All backend modules live in `packages/server-core`.
- The worker never opens an HTTP port. Until queues arrive in spec 2, it stays alive with a placeholder that spec 2 replaces.
- `packages/shared` cannot use Node APIs: its TypeScript config includes no Node types, so typecheck fails if it tries. It has no dependency on NestJS or React.
- Boundary and FSD violations are lint errors, not warnings, and CI runs them.
- No database, Redis, Docker, env validation or logger setup in this spec.

## Non goals

- Database, migrations, seeds, Redis, BullMQ, docker compose (spec 2).
- Env validation, pino logger, error format, health checks (spec 2).
- Auth, real pages, real modules or any business logic.
- Playwright and end to end tests (added with the flows they test).
- Docker images or deployment config.
- `AGENTS.md` and project docs (owned by `/audit` and `/sync`).

## Decisions

- **Backend split: `apps/api` and `apps/worker` as thin shells, modules in `packages/server-core`**: your choice, so the two processes are visibly separate on disk while sharing every module.
- **Internal packages are consumed as TypeScript source, with no build step of their own**: each backend app compiles `server-core` and `shared` into its own CommonJS output with SWC, keeping decorator metadata; Vite and Vitest read `shared` source directly. This removes build order races in dev and gives AC-4 one runnable output per app.
- **`server-core` exposes two root modules, one for the API and one for the worker**: each app loads only its root. Job processors live in a separate submodule per feature module, and only the worker root imports those submodules.
- **Module public surface is `index.ts`**: other modules and the apps import a module only through it, enforced by AC-8.
- **zod 4 is the contract library**, with a `nestjs-zod` version that supports it. `packages/shared` exposes one entry point.
- **shadcn/ui inside FSD**: components generate into `src/shared/ui`, helpers into `src/shared/lib`, and the `@/` alias points at `apps/web/src`.
- **pnpm workspaces only, no Turborepo or Nx**: about five packages, so an extra build orchestrator adds setup without real gains.
- **Node 24 LTS**: the current long term support line, supported into 2028.
- **`eslint-plugin-boundaries` for backend and package rules, Steiger for FSD**: Steiger is the official FSD linter; boundaries covers import rules Steiger does not.
- **Vitest as the single test runner**, with an SWC transform so Nest decorators keep their metadata in tests.
- **Conventional commits enforced with commitlint**: matches the agreed commit style and is checked on every commit.
- **Tailwind CSS with shadcn/ui** for the web app.

## Proposed stack

| Layer | Choice | Reason |
|---|---|---|
| Runtime | Node 24 LTS, TypeScript strict | Current LTS, required by the brief |
| Monorepo | pnpm workspaces, internal packages as TS source | Fast, strict dependency isolation, no build order in dev |
| Backend | NestJS compiled with SWC to CommonJS (api with HTTP, worker as application context) | Built in modules fit the modular monolith; SWC keeps decorator metadata |
| Contracts | zod 4, `nestjs-zod` | One schema for validation and types on both sides |
| Frontend | React, Vite, React Router, Tailwind CSS, shadcn/ui | Agreed in `docs/initial-decisions.md` |
| Quality | ESLint flat config, Prettier, boundaries plugin, Steiger, husky, lint-staged, commitlint | Rules enforced locally and in CI |
| Tests | Vitest with SWC transform, Supertest | One runner for all workspaces |
| CI | GitHub Actions | Repo is hosted on GitHub |

## Left to the builder

Package names and scope, tsconfig layout, whether each backend app bundles or compiles per file (as long as the decisions and AC-4 hold), the dev runner for the three processes, ports, placeholder module names used to prove the rules, how the lint proofs are implemented (fixture files on disk or a temp directory), library versions within the decisions, pnpm settings needed for packages with install scripts, and a short README with the commands.

## Context

The brief asks for a Node.js and TypeScript backend and a React frontend, designed for production: several instances, different workloads, work that runs outside API requests. `docs/initial-decisions.md` records the agreed stack and the plan of seven specs. This first spec only lays the foundation, so every later spec starts from a repo where structure and boundaries are already enforced instead of promised.

## Rationale

Splitting the backend into two app shells plus `packages/server-core` makes "one codebase, two processes" visible in the folder tree and lets each process load a different module set. Consuming internal packages as TypeScript source keeps that split cheap: no package builds before the apps, and dev reload works across packages. What gets worse: each backend app compiles code it does not own, and the build config must include the workspace packages. The runner up was one Nest app with two entrypoints, which has less wiring but a less visible split.

The injection test (AC-6) and the lint proofs (AC-8, AC-9) exist because these setups fail silently. A compile setup that drops decorator metadata still passes a simple `GET /` test and only breaks when the first real service is injected, and a misconfigured boundary rule simply never fires. Vitest with NestJS needs the SWC transform for this reason; that is the cost of one runner everywhere.

## Follow-up

- [x] After the build, run `/audit` to create `AGENTS.md` from the real structure.
- [ ] Spec 2, infrastructure, builds on this.
