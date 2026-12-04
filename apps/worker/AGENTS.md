# apps/worker

## Overview

The background process: a Nest application context (no HTTP) that loads `WorkerModule` from `@fena-test-task/server-core`. Runs queue consumers and scheduled jobs. Holds bootstrap code only.

## Commands

```bash
pnpm --filter @fena-test-task/worker dev
pnpm --filter @fena-test-task/worker build
pnpm --filter @fena-test-task/worker start
pnpm --filter @fena-test-task/worker test
```

## Conventions

- Never opens an HTTP port.
- Imports only `@fena-test-task/server-core` and `@fena-test-task/shared` public entries, never `apps/api` (lint enforced).
- Queues can be split across deployments with `WORKER_QUEUES` (`all`, or a list such as `email`; see `CONSUMER_QUEUES` in shared). Never reads `process.env`: config comes from `AppConfig`.
- `src/startup.test.ts` and `src/vitest.d.ts` are the same in `apps/api` and `apps/worker` on purpose: the lint boundary lets an app import only the server-core public entry, so test helpers cannot be shared between them.

## Gotchas

- Runtime dependencies of `server-core` must be declared here too (see `packages/server-core/AGENTS.md`).
- Its BullMQ workers keep the process alive. Tests need Docker (Testcontainers).

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
