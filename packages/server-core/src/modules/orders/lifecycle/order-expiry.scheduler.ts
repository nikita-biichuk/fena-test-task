import { Injectable, Logger } from '@nestjs/common';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { RequestContext } from '../../../infrastructure/logging';
import { QueuesService } from '../../../infrastructure/queue';
import { expiryDelayMs, expiryJobId, ORDER_EXPIRY_JOB_NAME } from '../domain/expiry';

export interface OrderExpiryJobData {
  orderId: string;
  requestId?: string;
}

const ORDER_EXPIRY_JOB_OPTIONS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 1000 },
  removeOnComplete: true,
  removeOnFail: 100,
} as const;

/** Adds the delayed expiry job; the sweeper covers it if Redis loses it. */
@Injectable()
export class OrderExpiryScheduler {
  private readonly logger = new Logger(OrderExpiryScheduler.name);

  constructor(private readonly queues: QueuesService) {}

  async schedule(order: { id: string; expiresAt: Date }, databaseNow: Date): Promise<void> {
    const requestId = RequestContext.requestId();
    try {
      await this.queues.addWithin(
        QUEUE_NAMES.orderExpiry,
        ORDER_EXPIRY_JOB_NAME,
        { orderId: order.id, ...(requestId ? { requestId } : {}) } satisfies OrderExpiryJobData,
        {
          ...ORDER_EXPIRY_JOB_OPTIONS,
          jobId: expiryJobId(order.id),
          delay: expiryDelayMs(order.expiresAt, databaseNow),
        },
      );
    } catch (error) {
      this.logger.error(
        `Could not schedule the expiry of order ${order.id}; the sweeper will expire it: ${(error as Error).message}`,
      );
    }
  }
}
