# Fena docs

Fena is a full stack shop built for the Fena engineering assessment: a storefront with cart, checkout and simulated payments, a customer account area, and an admin area for orders and refunds. It is built to production standards: several API instances, a separate worker for background jobs, and Postgres as the source of truth.

## How it is built

A pnpm monorepo with a modular monolith backend:

- `apps/api`: the HTTP process (NestJS).
- `apps/worker`: background jobs (NestJS, no HTTP).
- `apps/web`: the React app (storefront, account, admin).
- `packages/server-core`: every backend module, shared by api and worker.
- `packages/shared`: zod contracts and helpers used by both sides.

## How to run it

You need Node 24 (see `.nvmrc`) and pnpm 10. Then:

```bash
pnpm install
pnpm dev
```

The API runs on port 3000 and the web app on port 5173. The root [README](../README.md) lists every command. Database, Redis and Mailpit setup arrive with spec 2 (`<TBD>`).

## Pages

- [initial-decisions.md](initial-decisions.md): the agreed stack, layout, business rules and the plan of specs.
- `architecture.md`: `<TBD>`, written once the infrastructure and first modules exist.

## For AI tools

Conventions for agents live in `AGENTS.md` files (root and one per workspace). AI task files (specs, scope, reviews) live in `ai-tasks/`.
