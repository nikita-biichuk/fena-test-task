import { Inject, Injectable, Logger } from '@nestjs/common';
import type { JobsOptions } from 'bullmq';
import { QUEUE_NAMES, type EmailType } from '@fena-test-task/shared';
import { QueuesService } from '../../../infrastructure/queue';
import { OutboxRepository } from '../outbox/outbox.repository';
import { EMAIL_JOB_OPTIONS, jobOptionsFor, type EmailJobData } from './email-job';

const OUTBOX_STUCK_AFTER_MS = 5 * 60_000;

export const OUTBOX_RELAY_INTERVAL_MS = 3000;

const OUTBOX_RELAY_BATCH_SIZE = 100;

interface RelayResult {
  queued: number;
  requeued: number;
}

/** Puts rows stuck in `queued` back to `pending`, as Redis only holds a disposable to do list. */
@Injectable()
export class OutboxRelayService {
  private readonly logger = new Logger(OutboxRelayService.name);

  constructor(
    private readonly outbox: OutboxRepository,
    private readonly queues: QueuesService,
    @Inject(EMAIL_JOB_OPTIONS) private readonly jobOptions: JobsOptions,
  ) {}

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
          opts: { ...jobOptionsFor(row.type as EmailType, this.jobOptions), jobId: row.id },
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
