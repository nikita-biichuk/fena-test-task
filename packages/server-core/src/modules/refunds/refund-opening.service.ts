import { Injectable } from '@nestjs/common';
import type { AuditMetadata } from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import { CustomersService } from '../customers';
import { NotFoundError } from '../../infrastructure/errors';
import { OrderLifecycleService } from '../orders';
import { refundRequestRefusal } from './domain/refund-request';
import { RefundRefusedError } from './refunds.errors';
import { RefundsRepository } from './refunds.repository';
import type { RefundRow } from './refunds.schema';

/** The one way a refund is opened, for the customer and for an admin acting for them. */
@Injectable()
export class RefundOpeningService {
  constructor(
    private readonly repository: RefundsRepository,
    private readonly lifecycle: OrderLifecycleService,
    private readonly customers: CustomersService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Locks the order, checks it is paid, has no active refund and is inside the window (409 if
   * not), and inserts the refund. Call it in a transaction; the audit row is the customer's own
   * request unless an `actor` is given.
   */
  async open(
    orderId: string,
    windowDays: number,
    actor: AuditActor | undefined,
    metadata: AuditMetadata,
  ): Promise<RefundRow> {
    const order = await this.lifecycle.lockForRefund(orderId);
    // A deletion holds this order row until it commits, so after the wait the status read here
    // is final; no lock is taken on the customer, so the order of locks is unchanged.
    if ((await this.customers.findById(order.customerId))?.status === 'deleted') {
      throw new NotFoundError('Order not found.');
    }
    const refusal = refundRequestRefusal({
      orderStatus: order.status,
      hasActiveRefund: (await this.repository.findActiveByOrder(order.id)) !== undefined,
      paidAt: order.paidAt,
      now: order.now,
      windowDays,
    });
    if (refusal) throw new RefundRefusedError(refusal);

    const refund = await this.repository.insert({
      orderId: order.id,
      customerId: order.customerId,
      amountMinor: order.totalMinor,
      currency: order.currency,
    });
    await this.audit.record({
      action: 'refund.requested',
      actor: actor ?? { type: 'customer', id: order.customerId },
      target: { type: 'order', id: order.id },
      metadata: {
        refundId: refund.id,
        amountMinor: refund.amountMinor,
        currency: refund.currency,
        ...metadata,
      },
    });
    return refund;
  }
}
