import { Injectable } from '@nestjs/common';
import type { AdminOrderAction, AdminOrderActionResponse } from '@fena-test-task/shared';
import type { AuditActor, RequestOrigin } from '../../audit';
import { NotFoundError, requireUuid } from '../../../infrastructure/errors';
import { IdempotencyService, type IdempotentResult } from '../../../infrastructure/idempotency';
import { OrderLifecycleService } from '../../orders';
import { ConfirmationResendService } from '../../payments';
import { RefundsService } from '../../refunds';

interface ActionContext {
  actor: AuditActor;
  idempotencyKey: string;
  origin: RequestOrigin;
}

/**
 * What an admin can do to one order. Each action is a method of the module that owns the change
 * (which audits it in its own transaction); this only adds the `Idempotency-Key`, scoped per
 * order, so a double click or a retried request does the work once.
 */
@Injectable()
export class AdminOrderActionsService {
  constructor(
    private readonly lifecycle: OrderLifecycleService,
    private readonly confirmations: ConfirmationResendService,
    private readonly refunds: RefundsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** Closes a pending order now; 409 `ORDER_NOT_PENDING` for any other status. */
  expire(
    orderId: string,
    context: ActionContext,
  ): Promise<IdempotentResult<AdminOrderActionResponse>> {
    return this.once('expire', orderId, context, () =>
      this.lifecycle.expireByAdmin(orderId, context.actor),
    );
  }

  /** Queues the confirmation email of a paid or refunded order again. */
  resendConfirmation(
    orderId: string,
    context: ActionContext,
  ): Promise<IdempotentResult<AdminOrderActionResponse>> {
    return this.once('resend_confirmation', orderId, context, () =>
      this.confirmations.resend(orderId, context.actor),
    );
  }

  /** Opens the full refund of a paid order for the customer; the refund rules apply as they do to them. */
  async openRefund(
    orderId: string,
    context: ActionContext,
  ): Promise<IdempotentResult<AdminOrderActionResponse>> {
    const result = await this.refunds.requestForCustomer(orderId, context.actor, context);
    return {
      status: result.status,
      replayed: result.replayed,
      body: { action: 'open_refund', orderId },
    };
  }

  private once(
    action: AdminOrderAction,
    orderId: string,
    context: ActionContext,
    work: () => Promise<void>,
  ): Promise<IdempotentResult<AdminOrderActionResponse>> {
    requireUuid(orderId, () => new NotFoundError('Order not found.'));
    return this.idempotency.execute(
      {
        endpoint: `admin.orders.${action}`,
        resourceId: orderId,
        key: context.idempotencyKey,
        body: {},
      },
      async () => {
        await work();
        return { status: 200, body: { action, orderId } };
      },
    );
  }
}
