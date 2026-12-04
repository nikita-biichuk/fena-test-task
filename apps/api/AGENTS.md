# apps/api

## Overview

The HTTP process: bootstraps NestJS with `ApiModule` from `@fena-test-task/server-core`. Stateless and meant to run as several instances. Holds bootstrap code only; every controller and service lives in `packages/server-core`.

## Commands

```bash
pnpm --filter @fena-test-task/api dev      # port 3000, restarts on server-core edits
pnpm --filter @fena-test-task/api build    # SWC into dist/
pnpm --filter @fena-test-task/api start    # plain node on the build output
pnpm --filter @fena-test-task/api test
```

## Conventions

- Imports only `@fena-test-task/server-core` and `@fena-test-task/shared` public entries, never `apps/worker` (lint enforced).
- HTTP tests go through Supertest against the real Nest app.

## Gotchas

- Runtime dependencies of `server-core` must be declared here too (see `packages/server-core/AGENTS.md`).

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
