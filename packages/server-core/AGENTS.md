# packages/server-core

## Overview

Every backend module lives here. `apps/api` and `apps/worker` are thin shells that load one of the two root modules from this package. Consumed as TypeScript source: each backend app compiles it into its own `dist` with SWC.

## Key files

| File                         | Owns                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------- |
| `src/index.ts`               | public entry: `ApiModule`, `WorkerModule`, `registerGracefulShutdown`            |
| `src/roots/api.module.ts`    | modules loaded by the HTTP process                                               |
| `src/roots/worker.module.ts` | modules loaded by the worker, the only root module that loads `jobs/` submodules |
| `src/shutdown.ts`            | SIGTERM and SIGINT handling for both apps                                        |
| `src/modules/status/`        | placeholder module that shows the layout                                         |

## Commands

```bash
pnpm --filter @fena-test-task/server-core test
pnpm --filter @fena-test-task/server-core typecheck
```

## Conventions

Module layout (one bounded context per module):

```
src/modules/<name>/
  index.ts              public surface; the only file other modules and apps import
  <name>.module.ts
  <name>.controller.ts  HTTP + zod DTO validation
  <name>.service.ts     use cases, transactions, audit and outbox writes
  <name>.repository.ts  Drizzle queries only
  domain/               pure logic, no Nest or Drizzle imports, unit tested
  jobs/                 BullMQ processors, in their own submodule
```

- `index.ts` exports the module, plus the services and types other modules actually use. It never exports the repository.
- A module that needs another module's data calls that module's service and stores IDs, never joins its tables in its own repository.
- Only `roots/worker.module.ts` loads `jobs/` submodules (each module's `index.ts` re-exports its jobs module for it), so the API never registers a processor.
- Job handlers are idempotent: delivery is at least once.
- Domain events and names follow the business language in `docs/initial-decisions.md` (`OrderPlaced`, `RefundRequested`).

## Gotchas

- A new runtime dependency here must also be added to `apps/api` and `apps/worker` (`tools/lint-tests/src/dependency-parity.test.ts` fails otherwise), because the compiled code resolves packages from each app's `node_modules`.
- Tests use the SWC transform from `scripts/swc-options.mjs`; without it Nest DI by class type silently breaks.

## Agent skills

- [nestjs-best-practices](../../.agents/skills/nestjs-best-practices/): `kadajett/agent-nestjs-skills`, modules, DI, security, performance (this file and root `AGENTS.md` win where they differ)
- [redis-core](../../.agents/skills/redis-core/): `redis/agent-skills`, Redis data structures and key naming (queues, rate limits, cache)
- [redis-connections](../../.agents/skills/redis-connections/): `redis/agent-skills`, Redis clients, pooling, pipelining

MCP servers: Redis (recommended), Postgres (recommended).

## Related specs

- `ai-tasks/_root/0001-scaffold/spec.md`

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
