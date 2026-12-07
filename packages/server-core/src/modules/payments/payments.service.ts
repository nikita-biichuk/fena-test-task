import { Injectable } from '@nestjs/common';
import {
  type CustomerListQuery,
  type Currency,
  type PayOrderRequest,
  type PayOrderResponse,
  type PaymentAttempt,
  type PaymentFailureReason,
  type PaymentListResponse,
  type PaymentOutcome,
} from '@fena-test-task/shared';
import { AuditService, originMetadata, type AuditActor, type RequestOrigin } from '../audit';
import type { Principal } from '../auth';
import {
  AccountSuspendedError,
  CustomersService,
  greetingNameOf,
  orderingRefusal,
} from '../customers';
import { ApiConfig } from '../../infrastructure/config';
import { TransactionRunner } from '../../infrastructure/database';
import { NotFoundError } from '../../infrastructure/errors';
import { IdempotencyService, type IdempotentResult } from '../../infrastructure/idempotency';
import { OutboxService } from '../notifications';
import {
  OrderExpiredError,
  OrderLifecycleService,
  type OrderViewer,
  type PayableOrder,
} from '../orders';
import { RateLimiter } from '../../infrastructure/security';
import { confirmationEmailVariables } from './domain/confirmation-email';
import { PAY_LIMIT } from './domain/pay-limit';
import { PaymentsRepository } from './payments.repository';
import type { PaymentAttemptRow } from './payments.schema';
import { PaymentProvider, type ChargeResult } from './provider/payment-provider';

const PAY_ENDPOINT = 'orders.pay';

interface ExpiredOnPay {
  expired: true;
}

interface PayRequestContext {
  viewer: OrderViewer;
  idempotencyKey: string;
  origin: RequestOrigin;
}

/** Pays orders; email goes through the outbox and is never part of the payment. */
@Injectable()
export class PaymentsService {
  constructor(
    private readonly lifecycle: OrderLifecycleService,
    private readonly provider: PaymentProvider,
    private readonly repository: PaymentsRepository,
    private readonly idempotency: IdempotencyService,
    private readonly limiter: RateLimiter,
    private readonly customers: CustomersService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly config: ApiConfig,
  ) {}

  /** Pays an order: access check, idempotency claim, per order rate limit, pay transaction. */
  async pay(
    orderId: string,
    request: PayOrderRequest,
    context: PayRequestContext,
  ): Promise<IdempotentResult<PayOrderResponse>> {
    const order = await this.lifecycle.findPayTarget(orderId, context.viewer);
    // Before the idempotency claim, so a suspended account cannot pay by replaying a stored answer.
    await this.assertOwnerMayPay(order.customerId);

    const principal = context.viewer.principal;
    const payer: AuditActor =
      principal?.kind === 'customer' && principal.id === order.customerId
        ? { type: 'customer', id: principal.id }
        : { type: 'anonymous' };

    const result = await this.idempotency.execute<PayOrderResponse | ExpiredOnPay>(
      {
        endpoint: PAY_ENDPOINT,
        resourceId: order.id,
        key: context.idempotencyKey,
        body: request,
      },
      async () => {
        // Inside the work, so a replay of a stored answer or a duplicate in flight costs no token.
        await this.limiter.consume(
          [{ name: 'pay-order', subject: order.id, ...PAY_LIMIT }],
          'Too many payment attempts for this order. Try again in a minute.',
        );
        const body = await this.payInTransaction(order.id, request, payer, context.origin);
        // The expiry has to commit, so it is a stored 409 here and becomes the error just below.
        return 'expired' in body ? { status: 409, body } : { status: 200, body };
      },
    );
    if ('expired' in result.body) throw new OrderExpiredError();
    return { ...result, body: result.body };
  }

  private async assertOwnerMayPay(customerId: string): Promise<void> {
    const customer = await this.customers.findById(customerId);
    // A deleted owner is not refused here: an order that is no longer payable fails on its own.
    if (customer && orderingRefusal(customer.status) === 'suspended') {
      throw new AccountSuspendedError();
    }
  }

  // The order row stays locked through the provider call until
  // commit, so expiry cannot win while money is being taken.
  private async payInTransaction(
    orderId: string,
    request: PayOrderRequest,
    payer: AuditActor,
    origin: RequestOrigin,
  ): Promise<PayOrderResponse | ExpiredOnPay> {
    return this.transactions.run(async () => {
      const locked = await this.lifecycle.lockForPayment(orderId);
      if (locked.kind === 'expired') return { expired: true };
      const order = locked.order;
      const attemptNumber = (await this.repository.countForOrder(orderId)) + 1;
      const result = await this.provider.charge({
        orderId,
        amountMinor: order.totalMinor,
        currency: order.currency,
        simulate: request.simulate,
        attemptNumber,
      });
      return this.handleResult(order, result, { attemptNumber, payer, origin });
    });
  }

  /** The one path every payment result takes, inside the transaction holding the order lock. */
  async handleResult(
    order: PayableOrder,
    result: ChargeResult,
    meta: { attemptNumber: number; payer: AuditActor; origin: RequestOrigin },
  ): Promise<PayOrderResponse> {
    const succeeded = result.outcome === 'succeeded';
    await this.repository.insertAttempt({
      orderId: order.id,
      customerId: order.customerId,
      amountMinor: order.totalMinor,
      currency: order.currency,
      outcome: result.outcome,
      failureReason: result.outcome === 'failed' ? result.reason : null,
      provider: this.provider.name,
      providerReference: result.outcome === 'succeeded' ? result.providerReference : null,
    });
    await this.audit.record({
      action: succeeded ? 'payment.attempt_succeeded' : 'payment.attempt_failed',
      outcome: succeeded ? 'success' : 'failure',
      actor: meta.payer,
      target: { type: 'order', id: order.id },
      metadata: {
        attempt: meta.attemptNumber,
        amountMinor: order.totalMinor,
        currency: order.currency,
        ...(result.outcome === 'failed' ? { reason: result.reason } : {}),
        ...originMetadata(meta.origin),
      },
    });

    if (result.outcome === 'failed') {
      // The order stays pending and payable until it expires: read it back as it is.
      return {
        outcome: 'failed',
        reason: result.reason,
        order: await this.lifecycle.readOrder(order.id),
      };
    }

    const paid = await this.lifecycle.markPaid(order.id, meta.payer);
    const customer = await this.customers.findById(paid.customerId);
    await this.outbox.enqueue({
      type: 'order_confirmation',
      to: paid.order.email,
      variables: confirmationEmailVariables(
        paid.order,
        greetingNameOf(customer),
        this.config.webOrigins[0] as string,
      ),
      target: { type: 'order', id: order.id },
    });
    return { outcome: 'succeeded', reason: null, order: paid.order };
  }

  async listMine(principal: Principal, query: CustomerListQuery): Promise<PaymentListResponse> {
    if (principal.kind !== 'customer') throw new NotFoundError('Not found.');
    const { items, nextCursor, prevCursor } = await this.repository.listForCustomer(
      principal.id,
      query,
    );
    return { items: items.map(toPaymentAttempt), nextCursor, prevCursor };
  }
}

function toPaymentAttempt(row: PaymentAttemptRow): PaymentAttempt {
  return {
    id: row.id,
    orderId: row.orderId,
    amountMinor: row.amountMinor,
    currency: row.currency as Currency,
    outcome: row.outcome as PaymentOutcome,
    reason: row.failureReason as PaymentFailureReason | null,
    createdAt: row.createdAt.toISOString(),
  };
}
