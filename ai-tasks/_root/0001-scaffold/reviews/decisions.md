### D-1 NestJS 11 instead of the newest major
Chosen: NestJS 11.2.12 (`@nestjs/*`), pinned through the pnpm catalog.
Alternative: NestJS 12.6.3, which is the current `latest` on npm.
Why: `nestjs-zod` 5.6.0, the contract library the spec names, declares peer support for NestJS 10 and 11 only. The spec also wants CommonJS output. Moving to 12 is a small change once `nestjs-zod` supports it.
By: develop

### D-2 TypeScript 6.0 instead of 7
Chosen: TypeScript 6.0.3.
Alternative: TypeScript 7.0.2, the current `latest`.
Why: `typescript-eslint` 8.74 accepts TypeScript below 6.1 only. Linting is part of every acceptance check.
By: develop

### D-3 Backend build is a small SWC script, one output per app
Chosen: `scripts/backend.mjs` compiles each file with `@swc/core` (CommonJS, decorator metadata on). Each app compiles its own `src`, `packages/server-core/src` and `packages/shared/src` into `<app>/dist`, mirroring the repo layout. SWC `jsc.paths` rewrites `@fena/*` imports to relative paths, so plain `node dist/apps/<name>/src/main.js` runs. `dev` mode builds once, recompiles changed files with `fs.watch`, and runs `node --watch` on the output.
Alternative: `nest build` with the SWC builder, or a bundler such as tsup.
Why: the Nest CLI does not map workspace packages into one output, and esbuild based bundlers drop decorator metadata. Per file output keeps AC-4 (plain node) and AC-5 (restart on a `server-core` edit) simple, and `pnpm dev` needs no extra watcher tool. The decorator related SWC settings live in `scripts/swc-options.mjs` and are used by both the build and the Vitest configs of `api`, `worker` and `server-core`, so the compile that ships is the one the tests prove.
By: develop

### D-4 Backend apps repeat the runtime dependencies of server-core
Chosen: `apps/api` and `apps/worker` declare `@nestjs/common`, `@nestjs/core`, `rxjs`, `reflect-metadata` and `zod` themselves, using versions from the pnpm catalog.
Alternative: hoist everything with `node-linker=hoisted` or `public-hoist-pattern`.
Why: the compiled `server-core` code lives under each app's `dist`, so Node resolves its imports from the app's `node_modules`. Explicit dependencies keep pnpm strict, and the catalog stops versions drifting. `nestjs-zod` is declared there too. `@nestjs/platform-express` is only in the API, because the worker never opens HTTP. `tools/lint-tests/src/dependency-parity.test.ts` fails when a runtime dependency of `server-core` or `shared` is missing from either app, since nothing else would catch it before runtime.
By: develop

### D-5 Signals are handled by hand, not with Nest shutdown hooks
Chosen: both `main.ts` files call `registerGracefulShutdown(app)` from the `server-core` public entry. It listens for SIGTERM and SIGINT, calls `app.close()` once, then `process.exit(0)`. If the close has not finished after 8 seconds it exits with code 1, so a hanging request or hook cannot keep the process alive. The API also creates its app with `forceCloseConnections: true`.
Alternative: `app.enableShutdownHooks()`.
Why: Nest's hooks re-send the signal to the process after closing, so the exit code is not 0. AC-4 needs exit code 0, and an exit within 10 seconds has to hold when a close hangs too.
By: develop

### D-6 Placeholder module is `status`, worker stays alive with a timer
Chosen: one real module, `status` (`GET /` returns `{ name, status }` built from a `@fena/shared` schema type). Its `jobs/` submodule holds `WorkerKeepAliveService`, a 60 second interval that logs `Worker started` and is cleared on shutdown. Only `WorkerModule` imports `StatusJobsModule`.
Alternative: a bare `setInterval` in `worker/main.ts`.
Why: keeps the apps as pure bootstrap code and shows the `jobs/` submodule layout from the decisions. Spec 2 replaces the timer with queue processors.
By: develop

### D-7 Boundary rules use eslint-plugin-boundaries 7 `dependencies` with a default of disallow
Chosen: elements are `server-module` (captures the module name), `server-core`, `shared`, `app-api`, `app-worker`, `app-web`, matched from the repo root. Allowed edges are listed, everything else is an error. Entry points are checked with `fileInternalPath` (`index.ts` for a module, `src/index.ts` for `server-core` and `shared`). `no-restricted-imports` also blocks `@fena/server-core/*` and `@fena/shared/*` subpaths, and blocks the backend packages in the web app, because a name that does not resolve is not checked by `boundaries`.
Alternative: only `boundaries/dependencies`.
Why: a default of disallow means a new package or layer cannot silently skip the rules. `boundaries/dependencies` only judges imports of known elements, so `boundaries/no-unknown-dependencies` is on as well: an import that lands in a folder matching no element (a new `packages/*` or `tools/*` folder) is an error until that folder gets an element. The extra restricted import patterns cover imports that the resolver cannot follow.
By: develop

### D-8 Lint proofs lint fixture files under a pretend path
Chosen: `tools/lint-tests/fixtures/eslint/*.fixture.ts` carry a header with `lint-as` (a repo path) and `expect` (`pass` or a rule id). The test lints the content with the repo's real ESLint config using that path. FSD proofs are small FSD trees under `fixtures/fsd/`, run with the web app's real `steiger.config.ts`. ESLint, Prettier and TypeScript all skip the fixtures folder.
Alternative: temp directories created on every run.
Why: fixtures stay readable in the repo, nothing is copied, and AC-10 is a direct check that the fixtures are ignored by the normal config.
By: develop

### D-9 Vitest configs are `.mts`, root runs all projects
Chosen: each workspace has `vitest.config.mts`, and the root `vitest.config.ts` lists `projects` for `apps/*`, `packages/*` and `tools/*`. `pnpm test` runs one `vitest run` at the root.
Alternative: `pnpm -r test`.
Why: the backend apps cannot set `"type": "module"` (their `dist` is CommonJS), so `.mts` avoids the config loader warning. One root run gives one report.
By: develop

### D-10 `packages/shared` is type checked twice
Chosen: `tsconfig.json` covers non test sources with `types: []`. `tsconfig.test.json` adds Node types for test files and the Vitest config.
Alternative: one config.
Why: Vitest's own types pull in `@types/node`, so with one config a stray `process` use in shared code would not fail typecheck. The split keeps the AC and constraint real.
By: develop

### D-11 shadcn generated into FSD, with the classic `cn` helper
Chosen: `components.json` points `ui` to `@/shared/ui` and `lib` to `@/shared/lib`. The `radix-nova` preset was used. `shared/lib/utils.ts` is written with `clsx` and `tailwind-merge`.
Alternative: the `cn` npm package that the CLI generated.
Why: the generated import pulled in an unrelated tiny package. `clsx` plus `tailwind-merge` is the usual shadcn helper and is already a dependency.
By: develop

### D-12 Layouts are FSD widgets, routing lives in `app`
Chosen: `widgets/storefront-layout` and `widgets/admin-layout`, pages `storefront`, `admin`, `not-found`, routes in `app/routes/router.tsx`. Unknown paths show the not found page inside the layout of the area they fall under.
Alternative: layouts inside `app`.
Why: Steiger accepts it as is, and later specs can add real header content to the widgets. The visual direction (shadcn neutral theme, sidebar for admin, top bar for the shop) was my choice since none was given. No `design.md` was written, because the spec lists real pages as a non goal.
By: develop

### D-13 Planning folders are excluded from Prettier
Chosen: `ai-tasks` and `docs` are in `.prettierignore`.
Alternative: format them.
Why: those files are owned by other skills and Prettier rewrote their tables. Formatting them would change spec text without the owner's say.
By: develop

### D-14 Web FSD lint runs with `--fail-on-warnings`
Chosen: `steiger ./src --fail-on-warnings`.
Alternative: errors only.
Why: the spec says FSD violations are errors, and several Steiger rules report as warnings.
By: develop
