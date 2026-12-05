import { Logger } from '@nestjs/common';
import { DelayedError, type Job } from 'bullmq';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueueProcessor, type QueueJobHandler } from '../../../infrastructure/queue';
import { EXPIRY_JOB_MARGIN_MS } from '../domain/expiry';
import { OrderLifecycleService } from '../lifecycle/order-lifecycle.service';
import type { OrderExpiryJobData } from '../lifecycle/order-expiry.scheduler';

/**
 * Runs the delayed job of one order at its deadline and expires the order if it is still pending
 * and due. Idempotent, so a redelivered job or a sweeper that got there first changes nothing. A
 * job that wakes before the database says the order is due (the worker's clock runs ahead) is
 * moved back to delayed for the remaining time instead of being dropped.
 */
@QueueProcessor(QUEUE_NAMES.orderExpiry, { concurrency: 5 })
export class OrderExpiryProcessor implements QueueJobHandler {
  private readonly logger = new Logger(OrderExpiryProcessor.name);

  constructor(private readonly lifecycle: OrderLifecycleService) {}

  async process(job: Job<OrderExpiryJobData>, token?: string): Promise<'expired' | 'skipped'> {
    const result = await this.lifecycle.expire(job.data.orderId, 'job');
    if (typeof result === 'object') {
      const wait = result.remainingMs + EXPIRY_JOB_MARGIN_MS;
      this.logger.warn(`Order ${job.data.orderId} is not due yet, waiting ${wait} ms more`);
      await job.moveToDelayed(Date.now() + wait, token);
      // Tells the worker that the job was moved, so it is neither completed nor failed.
      throw new DelayedError();
    }
    if (result === 'expired') this.logger.log(`Order ${job.data.orderId} expired`);
    return result;
  }
}
