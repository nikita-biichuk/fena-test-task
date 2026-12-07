# Architecture

One backend codebase runs as two processes: an **API** that serves HTTP and a **worker** that runs background jobs. Postgres is the source of truth. Redis only holds queues and rate-limit counters.

```mermaid
flowchart TB
    browser(["Browser<br/>shop · account · admin"])

    subgraph edgeLayer [Edge]
        cdn["CDN<br/>React SPA static files"]
        lb["Load balancer<br/>TLS · health checks"]
    end

    subgraph apiLayer ["API × N (NestJS, stateless)"]
        api["catalog · orders · coupons · payments · refunds<br/>customers · account · auth · admin · tickets<br/>notifications · settings · audit"]
    end

    subgraph workerLayer ["Worker × N (NestJS, no HTTP)"]
        worker["order-expiry · expiry-sweeper<br/>outbox-relay · email<br/>refunds · refund-sweeper · maintenance"]
    end

    subgraph dataLayer [Data]
        pg[("PostgreSQL<br/>source of truth")]
        redis[("Redis<br/>BullMQ queues · rate limits")]
    end

    subgraph extLayer [Third parties]
        psp["Payment provider<br/>(mock locally)"]
        smtp["Email provider<br/>(Mailpit locally)"]
    end

    browser -->|"(1) load app"| cdn
    browser -->|"(2) REST /api"| lb
    lb --> api
    api -->|"(3) transactions"| pg
    api -->|"(4) enqueue jobs"| redis
    api -->|"(5) charge"| psp
    redis -->|"(6) deliver jobs"| worker
    worker -->|"(7) read / update"| pg
    worker -->|"(8) send email"| smtp
    worker -->|"(9) refund"| psp
```

| # | Connection | What travels |
| --- | --- | --- |
| 1 | Browser → CDN | The React app's static files |
| 2 | Browser → load balancer → API | JSON over HTTPS, a session cookie, an `Idempotency-Key` on writes |
| 3 | API → Postgres | One transaction per use case: order, stock, coupon, payment, outbox row, audit row |
| 4 | API → Redis | Delayed expiry job per order, refund jobs, rate-limit counters |
| 5 | API → payment provider | The charge, made while the order row is locked |
| 6 | Redis → worker | Jobs, at least once (every handler is idempotent) |
| 7 | Worker → Postgres | Expire orders, read the outbox, finish refunds, purge old rows |
| 8 | Worker → email provider | Confirmation and refund emails, retried with backoff |
| 9 | Worker → payment provider | Refunds |

| Component | Role |
| --- | --- |
| Web app | React SPA: shop, checkout, account, admin |
| API | REST under `/api`. Stateless (sessions in Postgres, limits in Redis), so it scales by adding instances |
| Worker | Background jobs. No HTTP. `WORKER_QUEUES` lets each deployment run only some queues |
| PostgreSQL | All business data, the email outbox, sessions, idempotency keys, the audit log |
| Redis | Queues and shared rate limits only. Losing it loses no data: sweepers rebuild jobs from Postgres |

## Main flows

- **Place an order.** One transaction reserves stock and the coupon, prices the order on the server, and schedules a delayed expiry job.
- **Pay.** Locks the order, records the attempt, marks it paid and writes the confirmation email to an outbox table, all in one transaction. It responds without waiting for the email.
- **Email.** The worker picks up outbox rows and sends them with retries. A failure never touches the payment.
- **Expiry.** A delayed job per order, plus a sweeper every minute in case a job is lost. It needs no browser. Pay and expiry both update only a `pending` order, so exactly one wins.
- **Refund.** The customer requests it, an admin approves it, and the worker processes it. On success the order becomes `refunded` and an email is sent.
- **Support ticket.** The `tickets` module takes a message from anyone: a guest gives an email, a logged in customer's comes from the session and may link one of their orders. One transaction saves the ticket and, within a cap of 3 an hour per address, queues a confirmation that carries only the ticket number (never the sender's words). The request needs an `Idempotency-Key` and is limited to 5 an hour per client. There is no reply in the app: an admin opens the ticket (nav badge and dashboard show the open count), answers from their own mail client with a `mailto:` link, and closes it. Deleting an account anonymises its tickets, and the hourly sweeper anonymises tickets closed for 90 days.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> pending
    pending --> paid
    pending --> expired
    paid --> refunded
```

## Local vs production

| | Local | Production |
| --- | --- | --- |
| API, worker, web | Implemented | Same code, more instances |
| Postgres, Redis | Docker | Managed, with backups |
| Queues and scheduled jobs | Implemented (BullMQ) | Same |
| Email | Real SMTP into Mailpit | Real provider |
| Payments and refunds | Simulated (mock provider, buttons) | Real provider and webhooks |
| Load balancer, CDN, TLS | Not present | Needed |

## Production readiness

- A real payment provider with webhooks, and an "in progress" payment state instead of holding a row lock during the call.
- Secrets in a secrets manager, not `.env` files.
- Managed Postgres and Redis, connection pooling, migrations as a deploy step.
- A real email provider with bounce handling.
- Metrics, tracing and alerts (failed emails, queue backlog, worker down).
- Container images, with the platform calling the existing health checks (`/api/health/live`, `/ready`, `/worker`), and SSO or 2FA for admins.
- Support tickets are one way today. Two way replies stored in the app, attachments, assignment to an admin and response time targets (SLAs) are the next step.
