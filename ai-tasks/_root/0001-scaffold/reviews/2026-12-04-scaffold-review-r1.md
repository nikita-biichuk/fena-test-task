# Review, feat/scaffold, 2026-12-04

**Reviewed by**: claude-opus-5-5 (author model not recorded; built by /develop)
**Scope**: 137 files, branch vs main (merge base 0e8bf73)
**Verdict**: Approve with nits

## Summary

The change scaffolds the pnpm monorepo: thin NestJS api and worker shells around `packages/server-core`, a browser-safe `packages/shared`, a React/Vite/shadcn web app laid out in FSD, and ESLint boundaries and Steiger rules with automated proofs. It is in good shape. I re-ran `pnpm install --frozen-lockfile`, `format:check`, `lint`, `typecheck`, `test` (7 files, 35 tests) and `build`, and all exit 0. I also started the built api and worker with plain `node`: `GET /` returned `{"name":"fena","status":"ok"}`, both exited 0 at once on SIGTERM, and the worker logged `Worker started`. Running api `dev` and touching a `server-core` file caused exactly one restart, with no orphaned process. commitlint rejects `update stuff` and accepts `chore: update stuff`. No acceptance criterion is broken. The findings are gaps where the safety nets are weaker than the decision log and README say: imports into unmatched folders skip the boundary rules, the runtime dependency list duplicated by D-4 has already drifted (`nestjs-zod`), and the production SWC config has no automated proof.

## Minor

### 🟡 Imports into folders that match no element skip the "default disallow" boundary rule, `eslint.config.mjs:70-117`
**Status**: fixed (enabled `boundaries/no-unknown-dependencies`; fixtures shared-imports-unknown and web-imports-unknown prove it, D-7 updated)
**Problem**: D-7 says a default of `disallow` means "a new package or layer cannot silently skip the rules", and README line 38 says `shared` "imports nothing else". In practice, `boundaries/dependencies` only checks imports whose target is a known element. I probed with the real config. `packages/shared/src/x.ts` importing `../../../tools/lint-tests/src/paths` or `../../../scripts/backend.mjs` passes. `apps/web/src/...` importing `tools/lint-tests/src/paths` passes. A server module importing `tools/...` passes. Any new workspace such as `packages/db` matches no element pattern, so `shared` and `web` could import it freely until someone adds an element.
**Why it matters**: the rule that is supposed to fail closed actually fails open for new folders, and spec 2 is likely to add some (infrastructure packages, db code). The decision log (D-7) and the README overstate the guarantee.
**Suggested fix**: enable `boundaries/no-unknown` (and possibly `boundaries/no-unknown-files`) for the boundary-scoped files, or add a catch-all element such as `packages/*` or `tools/*` with no allow policy. Add one fixture, for example `shared-imports-unknown.fixture.ts`, that proves an unmatched target fails. Correct D-7's wording if you keep the current behavior.

### 🟡 Runtime dependency duplication (D-4) has already drifted: `nestjs-zod`, `packages/server-core/package.json:18`
**Status**: fixed (`nestjs-zod` added to both apps; `tools/lint-tests/src/dependency-parity.test.ts` guards parity; D-4 updated)
**Problem**: per D-4, compiled `server-core` code under `apps/<app>/dist/packages/...` resolves its imports from the app's `node_modules`, so every runtime dependency of `server-core` and `shared` must be repeated in both `apps/api/package.json` and `apps/worker/package.json`. `server-core` already declares `nestjs-zod`, but neither app does. It is unused today. The first `import ... from 'nestjs-zod'` in `server-core` will pass typecheck, tests (Vitest resolves from `packages/server-core`) and `pnpm build`, then fail at runtime in `pnpm dev` and in the built apps with `Cannot find module 'nestjs-zod'`.
**Why it matters**: this trap is invisible to every automated gate, and spec 2 will add several runtime dependencies to `server-core` (drizzle, bullmq, pino).
**Suggested fix**: keep D-4, but add a guard. A small Vitest test in `tools/lint-tests` (or a script in CI) can assert that each backend app's `dependencies` include every `dependencies` entry of `@fena/server-core` and `@fena/shared`. Add `nestjs-zod` to both apps now, or remove it from `server-core` until it is used.

### 🟡 AC-6 proves DI only under the test transform, not the production compile, `scripts/backend.mjs:31-49`
**Status**: fixed (decorator SWC settings exported from `scripts/swc-options.mjs`, used by `backend.mjs` and the three backend Vitest configs; D-3 updated)
**Problem**: the AC-6 test (`status.controller.test.ts`) runs through `unplugin-swc` with its defaults in `vitest.config.mts`. The production build uses a separate, hand-written SWC options object in `scripts/backend.mjs` (`decoratorMetadata`, `legacyDecorator`, `keepClassNames`, CommonJS). The two configs are independent. If someone edits `backend.mjs` and drops metadata, every test still passes and only a manual `/check verify` of the built app would notice. The spec's rationale for AC-6 is exactly that "a compile setup that drops decorator metadata ... only breaks when the first real service is injected".
**Why it matters**: the automated proof does not cover the compile path that ships. I confirmed by hand that the built API serves `GET /` through the injected service, so it works today, but nothing keeps it working.
**Suggested fix**: export the SWC options from one module and use it from both `backend.mjs` and the three backend `vitest.config.mts` files, so the configs cannot drift. Alternatively, add a test that runs `backend.mjs build` into a temp directory, `require`s the built `ApiModule`, and calls `GET /` through Supertest.

### 🟡 Pre-commit hook skips `.mts` files, `lint-staged.config.mjs:3`
**Status**: fixed (glob widened to `*.{ts,tsx,mts,cts,js,mjs,cjs}`)
**Problem**: the globs cover `*.{ts,tsx,js,mjs,cjs}` and `*.{json,md,...}` but not `.mts`/`.cts`. The repo already has five `vitest.config.mts` files, and D-9 makes `.mts` the convention for every new workspace. A staged `.mts` file is neither formatted nor linted before commit, so it can only fail later in CI at `format:check` or `lint`.
**Why it matters**: AC-12 says the hook formats and lints the staged files, and it silently misses this file type.
**Suggested fix**: widen the first glob to `*.{ts,tsx,mts,cts,js,mjs,cjs}`.

### 🟡 Shutdown has no upper bound, `apps/api/src/main.ts:9-16`, `apps/worker/src/main.ts:9-16`
**Status**: fixed (`registerGracefulShutdown` in `server-core` with once-only guard and 8 s unref'd timer, plus a test; API uses `forceCloseConnections`; D-5 updated)
**Problem**: `shutdown` waits on `app.close()` with no timeout. For the api, an in-flight or long-lived request keeps `server.close()` pending. For the worker, a future hook that hangs (spec 2 adds BullMQ workers and DB pools) does the same, and the process never exits. A second signal of the other kind (SIGINT after SIGTERM) also calls `app.close()` a second time while the first close is still running.
**Why it matters**: AC-4 requires an exit within 10 seconds of SIGTERM. That holds with no traffic, but not in general. Under an orchestrator, the process would be SIGKILLed instead of exiting cleanly.
**Suggested fix**: in `shutdown`, guard against running twice and start an `unref()`'d timer (for example 8 s) that calls `process.exit(1)`. For the api, consider Nest's `forceCloseConnections: true`. This could be a shared helper exported from `server-core` (from its public entry, so the apps stay bootstrap-only).

## Nits

- ⚪ `apps/web/package.json:16,24`: `@fontsource-variable/geist` and `shadcn` use caret ranges while every other dependency is pinned exactly. `shadcn` is the CLI, kept only for `shadcn/tailwind.css`, so it fits better in `devDependencies`. **Status**: fixed (both pinned exactly, `shadcn` moved to devDependencies)
- ⚪ `apps/web/src/shared/ui/separator.tsx`: unused, and `lucide-react` (`apps/web/package.json:19`) is never imported. Both are leftovers from the generator. **Status**: fixed (`separator.tsx` deleted, `lucide-react` removed)
- ⚪ `.github/workflows/ci.yml:7`: no `permissions: contents: read` and no `concurrency` group. With `push` plus `pull_request`, PR branches run twice. **Status**: fixed (added `permissions: contents: read` and a concurrency group; push plus pull_request triggers kept because AC-13 requires both)
- ⚪ `tools/lint-tests/fixtures/eslint/`: no failing fixture for `apps/worker` importing a `server-core` internal path, or for `apps/web` importing `apps/worker`. The policies cover both, so this is only a gap in the proofs. **Status**: fixed (added worker-imports-core-internal-root and web-imports-worker fixtures)
- ⚪ `packages/server-core/src/modules/status/index.ts:3`: the spec decision "only the worker root imports job submodules" is a convention, not a lint rule. `ApiModule` could import `StatusJobsModule` without any error. **Status**: skipped (the convention is in the spec; a lint rule for it is new behavior, better added with the first real jobs submodules in spec 2)
- ⚪ `scripts/backend.mjs:89`: deleting a source file removes the `.js` but leaves the `.js.map`. Deleting or renaming a directory leaves stale output in `dist` until the next full build. **Status**: fixed for the `.js.map` leftover; skipped for stale output after a directory rename or delete (the next full build clears it)
- ⚪ `package.json:15`: the root `typecheck` covers workspaces only, so `vitest.config.ts`, `eslint.config.mjs` and `scripts/backend.mjs` are never type checked. **Status**: skipped (type checking root config files needs a new tsconfig and wiring; out of scope for a nit)

## Strengths

- The lint proofs are strong. Fixtures carry their own `lint-as`/`expect` header and are linted with the real config under a pretend path, and AC-10 is checked directly with `isPathIgnored`. My extra probes confirmed that the rules fire for known elements across modules, roots, apps and packages.
- The AC-6 test is meaningful. It stubs the prototype and asserts the stubbed value comes back over HTTP, so a missing injection could not pass.
- D-10 (two tsconfigs for `shared`) correctly closes the gap where Vitest's types would pull in `@types/node`, and D-5 (manual signal handling) is well reasoned and verified to exit 0.
- The decision log is thorough and honest about version constraints (D-1, D-2). The dev runner restarts exactly once per change and leaves no orphan processes.

## Test coverage

Every workspace has at least one Vitest test, and `pnpm test` runs 35 tests across 7 files (AC-11). The api test calls `GET /` through Supertest. AC-8, AC-9 and AC-10 are covered by real-config lint tests, and the AC-7 routing is covered by the router test (layouts, 404 under both areas, shadcn Button). Not covered by automated tests:
- the production SWC compile path in `scripts/backend.mjs` (see the Minor above);
- the `WorkerKeepAliveService` lifecycle, which the worker test boots and closes but does not assert (start log, timer cleared);
- the dependency parity that D-4 relies on.

AC-1, AC-3, AC-4, AC-5, AC-7 (375px), AC-12 and AC-13 are `verify` items. I spot-checked AC-1, AC-4, AC-5 (api only) and AC-12 by hand, and all passed. The rest are left for `/check verify`.
