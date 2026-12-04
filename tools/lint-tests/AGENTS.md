# tools/lint-tests

## Overview

Vitest tests that prove the import boundary rules (ESLint) and the FSD rules (Steiger) actually fire, using the repo's real configs. Also checks that the backend apps declare every runtime dependency of `server-core` and `shared`.

## Conventions

- ESLint proofs are `fixtures/eslint/*.fixture.ts`. Each starts with a header naming `lint-as` (the repo path it pretends to be) and `expect` (`pass` or a rule id).
- FSD proofs are small FSD trees under `fixtures/fsd/`, run with `apps/web/steiger.config.ts`.
- When you add or change a boundary rule, add a failing fixture and, where an import is allowed, a passing one.

## Gotchas

- ESLint, Prettier and TypeScript skip `fixtures/`, so the deliberate violations never reach `pnpm lint`.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
