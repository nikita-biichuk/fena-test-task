# Refund processing (worker)

`processing/refund-processing.service.ts`, `jobs/refund.processor.ts`, `jobs/refund-sweeper.processor.ts`.

## The job

- Added by `RefundJobScheduler` after the simulate transaction commits.
- Carries only the refund ID; its job ID names the refund and the attempt (BullMQ job IDs cannot contain `:`).

## `RefundProcessingService.process`

1. Lock the order (`OrderLifecycleService.lockForRefund`), then the refund row. Order before refund, always.
2. If the refund is no longer `processing`, stop (another run finished it).
3. Read the stored simulated outcome from the refund row.
4. Call `PaymentProvider.refund` (same seam as pay).
5. `handleResult`, the one path for results:
   - success: refund `refunded`, order `refunded` with the stock back once (`markRefunded`; the coupon redemption stays `consumed`, customer counters unchanged), audit, `refund_completed` email to the order's email snapshot;
   - failure: refund `refund_failed` with the reason, no email; the admin can simulate again.

## Why the outcome lives on the row

Redis is disposable. If the job is lost, the sweeper re-queues the refund and the new job reads the same outcome from Postgres, so a retry can never flip success into failure or the reverse.

## Sweeper

`refund-sweeper` every 60 s: refunds in `processing` for more than 60 s (database clock) are put back on the queue. It never changes a refund's state itself.

## Tests

`test/integration/refunds.int.test.ts` (states, races between two admins, the sweeper, emails), the account refund e2e journey, the admin e2e journey.
