# Tidy review, 2026-12-04, feat/scaffold

CI baseline: passing (`pnpm format:check`, `pnpm lint` with ESLint and Steiger, `pnpm typecheck`, `pnpm test` with 45 tests in 9 files, `pnpm build`).

Scope: `git diff 0e8bf73..HEAD` on `feat/scaffold`, without `pnpm-lock.yaml` and the review and decision markdown files. Conventions read from `docs/initial-decisions.md` and `reviews/decisions.md` (no `AGENTS.md` yet).

Boundaries: the declared rules (D-7 module and package boundaries, FSD layers through Steiger) were traced against the real imports. No violation found. The roots import `../modules/status` (the module index), the apps import only `@fena/server-core`, the web app imports only its own layers downward.

## Safe

- [x] fixed: `eslint.config.mjs:124-127`: the last block sets `globals.node` for `**/*.{js,mjs}`, but the block at lines 36 to 43 has no `files` filter and already gives every file `globals.node`. The block does nothing. -> Remove it.
- [x] fixed: `eslint.config.mjs:95-107`: the `server-module` policy and the `server-core` policy allow exactly the same targets, so you have to diff them by eye to see they match. -> Merge them into one policy with `from: { element: { types: ['server-module', 'server-core'] } }`, the same shape the backend apps policy already uses at line 110, and keep one comment that names both. The lint proofs in `tools/lint-tests` cover the result.
- [x] fixed: `scripts/backend.mjs:72-96`: the watcher callback nests four levels (watch, debounce timer, try and catch, if and else), the `else console.error(...)` sits unbraced after a braced `if`, and `outputPath(file)` is computed three times. -> Extract `async function recompile(file)` that compiles, or on `ENOENT` removes the output and its map, or logs the error. The watcher then only debounces and calls `recompile(file)`.
- [x] fixed: `scripts/backend.mjs:22-26` and `:42-45`: the two workspace packages are listed twice, once as `sourceRoots` and once as `jsc.paths`. Adding a third package means editing both lists in step. -> Keep one list (for example `{ '@fena/server-core': 'packages/server-core', '@fena/shared': 'packages/shared' }`) and derive both `sourceRoots` and `paths` from it.
- [x] fixed: `apps/web/src/app/routes/router.tsx:8`: `routes` is exported, but nothing outside this file imports it (the app and the test use `createAppRouter` and `createTestRouter`). -> Drop the `export`.
- [x] fixed: `packages/shared/tsconfig.json:4-5` and `packages/shared/tsconfig.test.json:3`: both repeat `"lib": ["ES2023"]`, which `tsconfig.base.json` already sets, and the comment about Node types sits on the `lib` line instead of the `types` line it explains. -> Remove the repeated `lib` from both and keep the comment directly above `"types": []`.

## Careful

- [x] fixed: `tools/lint-tests/package.json:12-13`, `apps/web/package.json:38`, root `package.json` (`eslint`), `apps/api/package.json:27-28` and `packages/server-core/package.json:27-28`: `eslint`, `steiger`, `supertest` and `@types/supertest` are each pinned by hand in two workspaces. `pnpm-workspace.yaml:6` declares the rule "Versions shared by more than one workspace live here so they cannot drift", and these four break it. -> Add them to the `catalog` and switch every reference to `catalog:`, then refresh the lockfile. Careful because it touches four manifests and the lockfile.
- [x] fixed: `tools/lint-tests/package.json:13`: the `steiger` dev dependency is never used. `src/steiger-fsd.test.ts:8` runs `apps/web/node_modules/.bin/steiger`, not the copy this workspace installs. -> Remove the dev dependency (this also settles half of the catalog finding above). Careful because it removes a dependency.
- [x] fixed: `apps/web/package.json:31`: `@testing-library/user-event` is imported nowhere in the web app. -> Remove it now and add it back with the first interactive component test (the checkout form in spec 4). Careful because it removes a dependency a near spec will want.
- [x] fixed: `apps/worker/src/main.ts` and `apps/worker/src/worker.test.ts`: the API keeps its app creation in `apps/api/src/app.ts` (`createApp()`), shared by `main.ts` and the test. The worker solves the same job a second way: the test rebuilds `NestFactory.createApplicationContext(WorkerModule)` by hand and repeats the `reflect-metadata` import, so it proves a copy of the bootstrap, not the one `main.ts` runs. -> Add `apps/worker/src/app.ts` exporting `createWorker(options?)` (it takes the `logger: false` the test passes), and call it from both `main.ts` and the test. Careful because it adds a file and changes the test call site.
- [x] fixed: `apps/api/vitest.config.mts:7`, `apps/worker/vitest.config.mts:7`, `packages/server-core/vitest.config.mts:8`: all three repeat `swc.vite({ module: { type: 'es6' }, jsc: swcJsc })`. D-3 shares `swcJsc` so the tested compile and the shipped compile cannot drift, but the plugin call around it can still drift between the three copies. -> Export a `swcVitePlugin()` from `scripts/swc-options.mjs` (with its type in `swc-options.d.mts`) and use it in all three configs. Careful because it changes imports across files and the declaration file.
- [x] fixed: `apps/web/vitest.config.mts:6-9`: repeats the React plugin and the `@` alias from `apps/web/vite.config.ts` (and the alias a third time in `tsconfig.json` `paths`). -> Build the test config with `mergeConfig(viteConfig, defineConfig({ test: { ... } }))` so the alias and plugins live in one place. Careful because the merge also brings the Tailwind plugin and the dev server settings into the test run; confirm `pnpm test` stays green.

## Notes (looked at, not findings)

- `nestjs-zod` is declared in `server-core`, `api` and `worker` but imported nowhere yet. It is a spec decision and logged in D-4, so it stays.
- `@fena/shared` in `apps/web/package.json` is not imported by web code yet, but the `web-imports-shared` lint fixture resolves through it, so it is load bearing.
- `CardAction`, `badgeVariants` and `buttonVariants` are unused exports of generated shadcn components. Generated library code, left as is.
