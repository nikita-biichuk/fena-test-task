# Background jobs

BullMQ on Redis, consumed only by the worker. Queue names: `packages/shared/src/common/queues.ts`.

| Queue | Kind | Owner | Does | Safety net |
| --- | --- | --- | --- | --- |
| `outbox-relay` | repeating, 3 s | notifications | Claims up to 100 `pending` outbox rows, marks them `queued`, adds one `email` job each (`jobId` = row ID); puts rows stuck in `queued` for 5 min back to `pending` | It is the safety net for emails |
| `email` | per email | notifications | Renders once, sends, marks `sent`; retries with capped exponential backoff | After the last attempt: row `failed`, job to `email-dlq` |
| `email-dlq` | dead letter | notifications | Never consumed; read by the admin failed emails page | Admin retry |
| `order-expiry` | delayed, per order | orders | Guarded expire at the deadline; `not_due` puts itself back to delayed | `expiry-sweeper` |
| `expiry-sweeper` | repeating, 60 s | orders | Expires every overdue pending order | Pay also expires an overdue order itself |
| `refunds` | per attempt | refunds | Locks order then refund, calls the provider, handles the result | `refund-sweeper` |
| `refund-sweeper` | repeating, 60 s | refunds | Re-queues refunds `processing` for over 60 s | |
| `maintenance-sweeper` | repeating, hourly | maintenance | Purges and anonymises past retention | Next run picks up the rest |

## Rules for jobs

- **At least once delivery.** Every handler must be idempotent: re-read state from Postgres, change it with guarded updates.
- **Jobs carry IDs only.** Never trust data in the job payload over the database. A refund's simulated outcome is stored on the refund row, not in the job.
- **Job IDs cannot contain `:`** (BullMQ).
- **Processors** are providers with `@QueueProcessor('<queue>')` (`infrastructure/queue/worker/queue-processor.ts`) inside a module's `jobs/` submodule, which only `roots/worker.module.ts` loads.
- **Schedules** (repeating jobs) are set in a handler's `setup()`, re-run every 15 s by `WorkerRunner`, with a fixed scheduler ID, so a Redis flush is healed without a restart.
- **`WORKER_QUEUES`** chooses which queues a worker consumes (dedicated email workers in production).
- **Heartbeat**: each worker writes `fena:worker-heartbeat:<id>` every 10 s (expires after 30 s). `GET /api/health/worker` returns 503 when none is fresh.

## Adding a job

1. Queue name in `packages/shared/src/common/queues.ts` (and `CONSUMER_QUEUES` if consumed).
2. Processor in `modules/<name>/jobs/`, exported through the module's jobs module and loaded by the worker root.
3. Schedule after the transaction commits, never inside it.
4. Decide the safety net: what rebuilds this job if Redis loses it?
5. Integration test through `worker-queues.int.test.ts` style helpers.
