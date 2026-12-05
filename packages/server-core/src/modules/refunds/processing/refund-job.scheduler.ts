import { Injectable, Logger } from '@nestjs/common';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { RequestContext } from '../../../infrastructure/logging';
import { QueuesService } from '../../../infrastructure/queue';
import { REFUND_JOB_NAME, refundJobId } from '../domain/refund-timing';

/** The outcome to simulate is not here: the job reads it from the refund row. */
export interface RefundJobData {
  refundId: string;
  requestId?: string;
}

const REFUND_JOB_OPTIONS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 1000 },
  removeOnComplete: true,
  // A failed job must not stay behind: its ID would make the sweeper's re-add a no-op forever.
  removeOnFail: true,
} as const;

/** Queues the refund job; its ID names refund and attempt, so adding it twice is harmless. */
@Injectable()
export class RefundJobScheduler {
  private readonly logger = new Logger(RefundJobScheduler.name);

  constructor(private readonly queues: QueuesService) {}

  /** Queues the job after the commit that moved the refund to `processing`. */
  async enqueue(refund: { id: string; attempts: number }): Promise<boolean> {
    const requestId = RequestContext.requestId();
    try {
      await this.queues.addWithin(
        QUEUE_NAMES.refunds,
        REFUND_JOB_NAME,
        { refundId: refund.id, ...(requestId ? { requestId } : {}) } satisfies RefundJobData,
        { ...REFUND_JOB_OPTIONS, jobId: refundJobId(refund.id, refund.attempts) },
      );
      return true;
    } catch (error) {
      this.logger.error(
        `Could not queue refund ${refund.id}; the sweeper will queue it again: ${(error as Error).message}`,
      );
      return false;
    }
  }
}
