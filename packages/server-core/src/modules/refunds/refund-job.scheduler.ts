import { Injectable, Logger } from '@nestjs/common';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { RequestContext } from '../logging';
import { QueuesService } from '../queue';
import { REFUND_JOB_NAME, refundJobId } from './domain/refund-timing';

/** Data of a refund job. The outcome to simulate is not here: the job reads it from the refund row. */
export interface RefundJobData {
  refundId: string;
  requestId?: string;
}

/** Retries of the job itself (the database was down when it ran): 5 tries, 1 s doubling. */
export const REFUND_JOB_OPTIONS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 1000 },
  removeOnComplete: true,
  // A failed job must not stay behind: its ID would make the sweeper's re-add a no-op forever.
  removeOnFail: true,
} as const;

/** The longest a request waits for Redis to take the job. The sweeper covers a slow or lost one. */
export const REFUND_SCHEDULE_TIMEOUT_MS = 2000;

/**
 * Puts the job that processes a refund on the `refunds` queue. The job ID names the refund and
 * its attempt, so adding it twice (the admin's click and the sweeper) is harmless. Postgres is
 * the source of truth: if Redis loses the job or this call fails, the sweeper adds it again.
 */
@Injectable()
export class RefundJobScheduler {
  private readonly logger = new Logger(RefundJobScheduler.name);

  constructor(private readonly queues: QueuesService) {}

  /**
   * Call after the transaction that moved the refund to `processing` committed, so the job never
   * runs before the refund is `processing`. Never throws: a failure is logged and the sweeper
   * picks the refund up within about a minute and a half.
   */
  async enqueue(refund: { id: string; attempts: number }): Promise<boolean> {
    const requestId = RequestContext.requestId();
    try {
      const added = this.queues
        .get(QUEUE_NAMES.refunds)
        .add(
          REFUND_JOB_NAME,
          { refundId: refund.id, ...(requestId ? { requestId } : {}) } satisfies RefundJobData,
          { ...REFUND_JOB_OPTIONS, jobId: refundJobId(refund.id, refund.attempts) },
        );
      // With Redis down the client queues the command and waits. The admin must not wait for that.
      added.catch(() => undefined);
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Redis did not answer within ${REFUND_SCHEDULE_TIMEOUT_MS} ms`)),
          REFUND_SCHEDULE_TIMEOUT_MS,
        );
      });
      try {
        await Promise.race([added, timeout]);
      } finally {
        clearTimeout(timer);
      }
      return true;
    } catch (error) {
      this.logger.error(
        `Could not queue refund ${refund.id}; the sweeper will queue it again: ${(error as Error).message}`,
      );
      return false;
    }
  }
}
