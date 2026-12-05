# tools/lint-tests

## Overview

Vitest tests that prove the import boundary rules (ESLint) and the FSD rules (Steiger) actually fire, using the repo's real configs. Also checks that the backend apps declare every runtime dependency of `server-core` and `shared`.

## Conventions

- ESLint proofs are `fixtures/eslint/*.fixture.ts`. Each starts with a header naming `lint-as` (the repo path it pretends to be) and `expect` (`pass` or a rule id).
- FSD proofs are small FSD trees under `fixtures/fsd/`, run with `apps/web/steiger.config.ts`. `grouped-clean` and `grouped-cross-import` prove slice groups (a group folder without an `index.ts`) pass, and that two slices in one group still cannot import each other.
- When you add or change a boundary rule, add a failing fixture and, where an import is allowed, a passing one.
- Web rules proven here: a literal or palette color in a class or style, a native `<select>` and a native date input (`native-*`, `shadcn-controls` pass) all fail `no-restricted-syntax`; code under `apps/web/src` importing `apps/web/test/` fails `no-restricted-imports`, while a unit test beside its file may (`web-*-test-helper`).
- Backend rules proven here (`packages/server-core`): a module uses another module or an infrastructure folder only through its `index.ts` (`module-imports-*`); infrastructure never imports `modules/` and its folders use each other only through `index.ts` (`infra-imports-*`); nothing under `src/` imports `test/` (`*-imports-test-helper`), while `test/` may use the roots, bootstrap and `index.ts` entries (`test-imports-*`); only the roots and tests import `modules/admin` (`*-imports-admin-*`, `admin-imports-*` for what admin may use); `process.env` only in `infrastructure/config`, unit tests and `test/`.

## Gotchas

- ESLint, Prettier and TypeScript skip `fixtures/`, so the deliberate violations never reach `pnpm lint`.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
