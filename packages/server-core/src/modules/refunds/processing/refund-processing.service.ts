import { Injectable, Logger } from '@nestjs/common';
import { formatMoney, orderReference } from '@fena-test-task/shared';
import { AuditService } from '../../audit';
import { CustomersService, greetingNameOf } from '../../customers';
import { TransactionRunner } from '../../../infrastructure/database';
import { ConflictError } from '../../../infrastructure/errors';
import { OutboxService } from '../../notifications';
import { OrderLifecycleService } from '../../orders';
import { PaymentProvider, type RefundResult } from '../../payments';
import { REFUND_STUCK_AFTER_SECONDS, REFUND_SWEEPER_BATCH_SIZE } from '../domain/refund-timing';
import { RefundJobScheduler } from './refund-job.scheduler';
import { RefundsRepository } from '../refunds.repository';
import type { RefundRow } from '../refunds.schema';

/** What one processing run did: finished the refund one way or the other, or left it alone. */
export type RefundProcessResult = 'refunded' | 'refund_failed' | 'skipped';

/** What one sweeper run did. */
export interface RefundSweepResult {
  found: number;
  queued: number;
}

/**
 * Runs an approved refund against the provider and records the result. The outcome to simulate
 * is read from the refund row (stored when the admin clicked), never from the job. One
 * transaction: the order row lock, then the refund row lock, then the provider, then the result.
 * Idempotent: a refund that is no longer `processing` is left alone, so a redelivered job or a
 * sweeper that got there second changes nothing, and stock is added back exactly once.
 */
@Injectable()
export class RefundProcessingService {
  private readonly logger = new Logger(RefundProcessingService.name);

  constructor(
    private readonly repository: RefundsRepository,
    private readonly lifecycle: OrderLifecycleService,
    private readonly provider: PaymentProvider,
    private readonly customers: CustomersService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly scheduler: RefundJobScheduler,
  ) {}

  /** Processes one refund. Safe to call twice: the second call finds it finished and does nothing. */
  async process(refundId: string): Promise<RefundProcessResult> {
    const peek = await this.repository.findById(refundId);
    if (!peek || peek.status !== 'processing') return 'skipped';

    return this.transactions.run(async () => {
      // Lock order: the order row, then the refund row (then products, inside `markRefunded`).
      await this.lifecycle.lockForRefund(peek.orderId);
      const refund = await this.repository.lockById(refundId);
      if (!refund || refund.status !== 'processing' || refund.simulatedOutcome === null) {
        return 'skipped';
      }
      const result = await this.provider.refund({
        refundId: refund.id,
        orderId: refund.orderId,
        amountMinor: refund.amountMinor,
        currency: refund.currency,
        simulate: refund.simulatedOutcome,
        attemptNumber: refund.attempts,
      });
      return this.handleResult(refund, result);
    });
  }

  /**
   * The one path every provider result takes, whether it came from the mock now or from a provider
   * webhook later. Call it inside the transaction that holds the order and refund row locks. A
   * success completes the refund, marks the order `refunded` with its stock back, and writes the
   * customer's email (to the address on the order) to the outbox. A failure records why and leaves the refund for an admin to
   * retry, with no email.
   */
  async handleResult(refund: RefundRow, result: RefundResult): Promise<RefundProcessResult> {
    const target = { type: 'order', id: refund.orderId } as const;
    const base = {
      refundId: refund.id,
      amountMinor: refund.amountMinor,
      currency: refund.currency,
      attempt: refund.attempts,
    };

    if (result.outcome === 'failed') {
      const failed = await this.repository.fail(refund.id, result.reason);
      if (!failed) throw new ConflictError('The refund is no longer processing.');
      await this.audit.record({
        action: 'refund.failed',
        outcome: 'failure',
        actor: { type: 'system' },
        target,
        metadata: { ...base, reason: result.reason },
      });
      return 'refund_failed';
    }

    const completed = await this.repository.complete(refund.id, result.providerReference);
    if (!completed) throw new ConflictError('The refund is no longer processing.');
    await this.lifecycle.markRefunded(refund.orderId, { type: 'system' });
    await this.audit.record({
      action: 'refund.completed',
      actor: { type: 'system' },
      target,
      metadata: base,
    });
    const customer = await this.customers.findById(refund.customerId);
    await this.outbox.enqueue({
      type: 'refund_completed',
      to: await this.lifecycle.findEmail(refund.orderId),
      variables: {
        name: greetingNameOf(customer),
        orderId: orderReference(refund.orderId),
        amount: formatMoney(refund.amountMinor, refund.currency),
      },
      target,
    });
    return 'refunded';
  }

  /**
   * The sweeper's work: puts refunds that have been `processing` for too long back on the queue
   * (the job was lost, or the worker died mid refund and its transaction rolled back). The job ID
   * names the attempt, so a refund whose job is merely waiting is not queued twice.
   */
  async sweepStuck(
    olderThanSeconds = REFUND_STUCK_AFTER_SECONDS,
    limit = REFUND_SWEEPER_BATCH_SIZE,
  ): Promise<RefundSweepResult> {
    const stuck = await this.repository.findStuck(olderThanSeconds, limit);
    let queued = 0;
    for (const refund of stuck) {
      if (await this.scheduler.enqueue(refund)) queued += 1;
    }
    if (stuck.length > 0) {
      this.logger.warn(`The sweeper found ${stuck.length} refunds stuck in processing`);
    }
    return { found: stuck.length, queued };
  }
}
