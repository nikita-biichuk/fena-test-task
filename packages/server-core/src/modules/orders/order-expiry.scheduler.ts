import { Injectable, Logger } from '@nestjs/common';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { RequestContext } from '../logging';
import { QueuesService } from '../queue';
import { expiryDelayMs, expiryJobId, ORDER_EXPIRY_JOB_NAME } from './domain/expiry';

/** Data of a delayed expiry job. */
export interface OrderExpiryJobData {
  orderId: string;
  requestId?: string;
}

/** Retries of the expiry job itself (the database was down when it ran): 5 tries, 1 s doubling. */
export const ORDER_EXPIRY_JOB_OPTIONS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 1000 },
  removeOnComplete: true,
  removeOnFail: 100,
} as const;

/** The longest the order request waits for Redis to take the job. The sweeper covers a slow or lost one. */
export const SCHEDULE_TIMEOUT_MS = 2000;

/**
 * Adds the delayed job that expires an order at its deadline, with no browser involved. The job
 * ID is the order ID, so adding it twice is harmless. Postgres is the source of truth: if Redis
 * loses the job (or this call fails), the sweeper still expires the order within about a minute.
 */
@Injectable()
export class OrderExpiryScheduler {
  private readonly logger = new Logger(OrderExpiryScheduler.name);

  constructor(private readonly queues: QueuesService) {}

  /** Call after the order's transaction committed, so the job never runs before the order exists. */
  async schedule(order: { id: string; expiresAt: Date }, databaseNow: Date): Promise<void> {
    const requestId = RequestContext.requestId();
    try {
      const added = this.queues
        .get(QUEUE_NAMES.orderExpiry)
        .add(
          ORDER_EXPIRY_JOB_NAME,
          { orderId: order.id, ...(requestId ? { requestId } : {}) } satisfies OrderExpiryJobData,
          {
            ...ORDER_EXPIRY_JOB_OPTIONS,
            jobId: expiryJobId(order.id),
            delay: expiryDelayMs(order.expiresAt, databaseNow),
          },
        );
      // With Redis down the client queues the command and waits. An order must not wait for that.
      added.catch(() => undefined);
      let timer: NodeJS.Timeout | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Redis did not answer within ${SCHEDULE_TIMEOUT_MS} ms`)),
          SCHEDULE_TIMEOUT_MS,
        );
      });
      try {
        await Promise.race([added, timeout]);
      } finally {
        clearTimeout(timer);
      }
    } catch (error) {
      this.logger.error(
        `Could not schedule the expiry of order ${order.id}; the sweeper will expire it: ${(error as Error).message}`,
      );
    }
  }
}
