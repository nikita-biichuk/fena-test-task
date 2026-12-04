import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueueProcessor, type QueueJobHandler } from '../../queue';
import { OrderLifecycleService } from '../order-lifecycle.service';
import type { OrderExpiryJobData } from '../order-expiry.scheduler';

/**
 * Runs the delayed job of one order at its deadline and expires the order if it is still pending
 * and due. Idempotent, so a redelivered job or a sweeper that got there first changes nothing.
 */
@QueueProcessor(QUEUE_NAMES.orderExpiry, { concurrency: 5 })
export class OrderExpiryProcessor implements QueueJobHandler {
  private readonly logger = new Logger(OrderExpiryProcessor.name);

  constructor(private readonly lifecycle: OrderLifecycleService) {}

  async process(job: Job<OrderExpiryJobData>): Promise<'expired' | 'skipped'> {
    const result = await this.lifecycle.expire(job.data.orderId, 'job');
    if (result === 'expired') this.logger.log(`Order ${job.data.orderId} expired`);
    return result;
  }
}
