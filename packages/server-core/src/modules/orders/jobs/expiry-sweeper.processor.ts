import { Logger } from '@nestjs/common';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueueProcessor, QueuesService, type QueueJobHandler } from '../../../infrastructure/queue';
import { EXPIRY_SWEEPER_INTERVAL_MS } from '../domain/expiry';
import { OrderLifecycleService } from '../lifecycle/order-lifecycle.service';

/** Expires pending orders whose delayed job was lost. */
@QueueProcessor(QUEUE_NAMES.expirySweeper)
export class ExpirySweeperProcessor implements QueueJobHandler {
  private readonly logger = new Logger(ExpirySweeperProcessor.name);

  constructor(
    private readonly lifecycle: OrderLifecycleService,
    private readonly queues: QueuesService,
  ) {}

  async process(): Promise<void> {
    await this.lifecycle.expireOverdue();
  }

  /** Safe on every worker start and on the runner's refresh timer: the scheduler ID is fixed. */
  async setup(): Promise<void> {
    await this.queues.upsertRepeat(
      QUEUE_NAMES.expirySweeper,
      'expiry-sweeper',
      EXPIRY_SWEEPER_INTERVAL_MS,
      'sweep',
    );
    this.logger.debug(`Expiry sweeper scheduled every ${EXPIRY_SWEEPER_INTERVAL_MS} ms`);
  }
}
