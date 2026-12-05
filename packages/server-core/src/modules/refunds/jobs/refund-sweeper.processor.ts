import { Logger } from '@nestjs/common';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueueProcessor, QueuesService, type QueueJobHandler } from '../../../infrastructure/queue';
import { REFUND_SWEEPER_INTERVAL_MS } from '../domain/refund-timing';
import { RefundProcessingService } from '../processing/refund-processing.service';

/** Puts refunds stuck in `processing` back on the queue (lost job or dead worker). */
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

  /** Safe on every worker start and on the runner's refresh timer: the scheduler ID is fixed. */
  async setup(): Promise<void> {
    await this.queues.upsertRepeat(
      QUEUE_NAMES.refundSweeper,
      'refund-sweeper',
      REFUND_SWEEPER_INTERVAL_MS,
      'sweep',
    );
    this.logger.debug(`Refund sweeper scheduled every ${REFUND_SWEEPER_INTERVAL_MS} ms`);
  }
}
