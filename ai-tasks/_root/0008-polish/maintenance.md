# 0008 part 11. A maintenance sweeper

**Parent**: [spec.md](spec.md)

Added after the engineer asked which workers exist and agreed one was missing: nothing deletes old sessions, login tokens or sent emails, so those tables grow forever and keep personal data longer than needed.

## Acceptance criteria

- **AC-46**: a new `maintenance-sweeper` queue, consumed by the worker like the other sweepers (in `CONSUMER_QUEUES`, splittable with `WORKER_QUEUES`, scheduled with a fixed scheduler ID so a lost schedule comes back), runs every hour and deletes:
  - sessions that expired or were revoked more than 7 days ago;
  - login tokens that were used or expired more than 1 day ago;
  - email outbox rows that were `sent` more than 90 days ago (a `failed` row stays, since the admin may still retry it);
  - expired idempotency keys, a job moved here from the `expiry-sweeper`, which then only expires orders.

  Each purge deletes in small batches so it never holds long locks or one huge transaction, logs how many rows it removed, is safe to run twice or on two workers at once, and touches nothing still live (an active session, an unused unexpired token, a pending or failed email, a key inside its 24 hours). The retention periods are named constants in one place. (`test`: an integration test per purge proves old rows go and live rows stay; a unit test for the cutoffs)

- **AC-47**: the worker docs (`apps/worker/AGENTS.md`, `packages/server-core/AGENTS.md`) list the new queue and the retention periods, and Bull Board shows the queue. (`review`)

## Non goals

- Purging audit rows (append only by design), orders, payments or refunds, an admin setting for the retention periods.

## Decisions

- **One hourly sweeper for all housekeeping**: these purges share a shape (old rows, batch delete, count) and none is urgent, so one schedule is simpler than one per table.
- **90 days for sent emails**: long enough to answer "did I get my confirmation?", short enough not to keep message bodies with personal data forever.

## Left to the builder

The batch size, the indexes the deletes need, where each purge method lives (each table's owning module or infrastructure folder exposes its own purge; the sweeper only calls them), and the job and scheduler names.
