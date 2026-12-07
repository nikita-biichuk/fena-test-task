# App docs for AI agents

How the Fena test task works, one folder per area, written for an agent that has to change the code. Read this file first, then only the folders for the area you touch.

## Precedence

1. The code and its tests are the truth.
2. `AGENTS.md` files (root and per workspace) are the rules: what you must and must not do.
3. These docs explain how things work and why, so you can apply the rules correctly.

If a doc here disagrees with the code or an `AGENTS.md`, trust those and fix the doc in the same change.

## Map

| Folder | Read when you touch |
| --- | --- |
| [architecture/](architecture/) | Anything: processes, request path, concurrency, jobs |
| [infrastructure/](infrastructure/) | `packages/server-core/src/infrastructure/` |
| [modules/auth/](modules/auth/) | Login links, sessions, guards, ownership |
| [modules/customers/](modules/customers/) | Customer records, counters, suspension rules |
| [modules/account/](modules/account/) | The customer's own area, edits, deletion |
| [modules/catalog/](modules/catalog/) | Products, stock, availability |
| [modules/coupons/](modules/coupons/) | Coupons, assignment, redemptions |
| [modules/orders/](modules/orders/) | Placing, pricing, expiry, order reads and lists |
| [modules/payments/](modules/payments/) | Pay, the provider seam, attempts |
| [modules/refunds/](modules/refunds/) | Refund states, decisions, processing |
| [modules/notifications/](modules/notifications/) | Email outbox, relay, delivery, templates |
| [modules/tickets/](modules/tickets/) | Support tickets |
| [modules/audit/](modules/audit/) | Audit rows, redaction |
| [modules/settings/](modules/settings/) | Runtime settings, public config |
| [modules/maintenance/](modules/maintenance/) | Retention and purges |
| [modules/admin/](modules/admin/) | Anything under `/api/admin` |
| [shared/](shared/) | `packages/shared` contracts |
| [web/](web/) | `apps/web` |
| [testing/](testing/) | Writing or fixing tests, e2e |

## One paragraph summary

A shop for GB and IE. `apps/api` (HTTP) and `apps/worker` (jobs) are thin shells over `packages/server-core`, a modular monolith. Postgres is the only source of truth; Redis holds BullMQ queues and rate limit counters and may be wiped at any time (sweepers rebuild work from Postgres). Money is integer minor units priced only on the server and snapshotted on the order. Every status change is a row lock plus a guarded update. Email goes through a transactional outbox. Writes that must not repeat take an `Idempotency-Key`. Every list pages by cursor. Contracts are zod schemas in `packages/shared`. The web app is a React SPA organised by Feature-Sliced Design.

## Conventions used in these docs

- Paths are relative to `packages/server-core/src/` unless they start with `apps/`, `packages/` or `tools/`.
- "Guarded update" means `UPDATE ... WHERE status IN (<allowed sources>)`; zero rows changed means another actor won.
- "Locks X then Y" is a required lock order, not a description; new code on the same rows must follow it.
