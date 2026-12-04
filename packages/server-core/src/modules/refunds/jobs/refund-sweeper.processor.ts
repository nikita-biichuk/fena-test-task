import { Logger } from '@nestjs/common';
import type { JobsOptions } from 'bullmq';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueueProcessor, QueuesService, type QueueJobHandler } from '../../queue';
import { REFUND_SWEEPER_INTERVAL_MS } from '../domain/refund-timing';
import { RefundProcessingService } from '../refund-processing.service';

/**
 * Every 30 seconds: puts refunds that have been `processing` for too long back on the refunds
 * queue (the job was lost, or the worker died mid refund). The repeat schedule lives in Redis and
 * is the same for every worker, so any number of workers can register it.
 */
@QueueProcessor(QUEUE_NAMES.refundSweeper)
export class RefundSweeperProcessor implements QueueJobHandler {
  private readonly logger = new Logger(RefundSweeperProcessor.name);

  constructor(
    private readonly processing: RefundProcessingService,
    private readonly queues: QueuesService,
  ) {}

  async process(): Promise<void> {
    await this.processing.sweepStuck();
  }

  /** Registers the repeating job. Safe on every worker start and on the runner's refresh timer: the scheduler ID is fixed. */
  async setup(): Promise<void> {
    const options: JobsOptions = { removeOnComplete: true, removeOnFail: 100 };
    await this.queues
      .get(QUEUE_NAMES.refundSweeper)
      .upsertJobScheduler(
        'refund-sweeper',
        { every: REFUND_SWEEPER_INTERVAL_MS },
        { name: 'sweep', opts: options },
      );
    this.logger.debug(`Refund sweeper scheduled every ${REFUND_SWEEPER_INTERVAL_MS} ms`);
  }
}
