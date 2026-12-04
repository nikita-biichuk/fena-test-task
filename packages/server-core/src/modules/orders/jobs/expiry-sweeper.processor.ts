import { Logger } from '@nestjs/common';
import type { JobsOptions } from 'bullmq';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { IdempotencyService } from '../../idempotency';
import { QueueProcessor, QueuesService, type QueueJobHandler } from '../../queue';
import { EXPIRY_SWEEPER_INTERVAL_MS } from '../domain/expiry';
import { OrderLifecycleService } from '../order-lifecycle.service';

/**
 * Every minute: expires pending orders past their deadline whose delayed job was lost, and
 * deletes idempotency keys older than 24 hours. The repeat schedule lives in Redis and is the
 * same for every worker, so any number of workers can register it.
 */
@QueueProcessor(QUEUE_NAMES.expirySweeper)
export class ExpirySweeperProcessor implements QueueJobHandler {
  private readonly logger = new Logger(ExpirySweeperProcessor.name);

  constructor(
    private readonly lifecycle: OrderLifecycleService,
    private readonly idempotency: IdempotencyService,
    private readonly queues: QueuesService,
  ) {}

  async process(): Promise<void> {
    await this.lifecycle.expireOverdue();
    const purged = await this.idempotency.purgeExpired();
    if (purged > 0) this.logger.log(`Deleted ${purged} expired idempotency keys`);
  }

  /** Registers the repeating job. Safe on every worker start and on the runner's refresh timer: the scheduler ID is fixed. */
  async setup(): Promise<void> {
    const options: JobsOptions = { removeOnComplete: true, removeOnFail: 100 };
    await this.queues
      .get(QUEUE_NAMES.expirySweeper)
      .upsertJobScheduler(
        'expiry-sweeper',
        { every: EXPIRY_SWEEPER_INTERVAL_MS },
        { name: 'sweep', opts: options },
      );
    this.logger.debug(`Expiry sweeper scheduled every ${EXPIRY_SWEEPER_INTERVAL_MS} ms`);
  }
}
