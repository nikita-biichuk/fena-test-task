import { Inject, Injectable, Logger } from '@nestjs/common';
import type { JobsOptions } from 'bullmq';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueuesService } from '../../../infrastructure/queue';
import { OutboxRepository } from '../outbox/outbox.repository';
import { EMAIL_JOB_OPTIONS, type EmailJobData } from './email-job';

/** How long a row may sit in `queued` before the relay queues it again. */
export const OUTBOX_STUCK_AFTER_MS = 5 * 60_000;

/** How often the relay looks for pending rows. */
export const OUTBOX_RELAY_INTERVAL_MS = 3000;

/** How many pending rows one relay run moves to the queue. */
export const OUTBOX_RELAY_BATCH_SIZE = 100;

/** What one relay run did. */
export interface RelayResult {
  queued: number;
  requeued: number;
}

/**
 * Moves committed outbox rows to the email queue. Redis only holds a to do list: if it is
 * flushed or a worker dies, the rows that were `queued` too long go back to `pending`.
 */
@Injectable()
export class OutboxRelayService {
  private readonly logger = new Logger(OutboxRelayService.name);

  constructor(
    private readonly outbox: OutboxRepository,
    private readonly queues: QueuesService,
    @Inject(EMAIL_JOB_OPTIONS) private readonly jobOptions: JobsOptions,
  ) {}

  /** One pass: requeue stuck rows, then queue every pending row (up to the batch size). */
  async run(stuckAfterMs = OUTBOX_STUCK_AFTER_MS): Promise<RelayResult> {
    const requeued = await this.outbox.requeueStuck(stuckAfterMs);
    if (requeued > 0) this.logger.warn(`Requeued ${requeued} outbox rows stuck in queued`);

    const claimed = await this.outbox.claimPending(OUTBOX_RELAY_BATCH_SIZE);
    if (claimed.length === 0) return { queued: 0, requeued };

    try {
      // jobId = outbox row ID: a second add for the same row is ignored while its job exists.
      await this.queues.get(QUEUE_NAMES.email).addBulk(
        claimed.map((row) => ({
          name: 'send',
          data: {
            outboxId: row.id,
            ...(row.requestId ? { requestId: row.requestId } : {}),
          } satisfies EmailJobData,
          opts: { ...this.jobOptions, jobId: row.id },
        })),
      );
    } catch (error) {
      await this.outbox.revertToPending(claimed.map((row) => row.id));
      throw error;
    }
    this.logger.log(`Queued ${claimed.length} outbox rows`);
    return { queued: claimed.length, requeued };
  }
}
