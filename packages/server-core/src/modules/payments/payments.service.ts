import { Injectable } from '@nestjs/common';
import {
  CUSTOMER_LIST_PAGE_SIZE,
  takePage,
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
import { CustomersService, greetingNameOf } from '../customers';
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

/** The endpoint name pay idempotency keys are scoped to (together with the order). */
export const PAY_ENDPOINT = 'orders.pay';

/** The stored answer of a pay request that found the order past its deadline and expired it. */
interface ExpiredOnPay {
  expired: true;
}

/** What `PaymentsService.pay` needs to know about the request. */
export interface PayRequestContext {
  viewer: OrderViewer;
  idempotencyKey: string;
  origin: RequestOrigin;
}

/**
 * Simulated payments. Checks who may pay and the rate limit, then runs the payment behind an
 * idempotency key: one transaction that locks the order row, asks the provider and records the
 * result through `handleResult`. Email is never part of it: success writes an outbox row and the
 * worker sends it later.
 */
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
  ) {}

  /**
   * Pays an order (or records a failed attempt). Order of events: the viewer must own the order or
   * hold its token (else 404); then the idempotency key is claimed before any work, and the work
   * runs under it: at most 10 new requests per order per minute (a repeat of a key costs none),
   * then the pay transaction. A repeat of the same key returns the stored response and creates no
   * attempt. An order past its deadline is expired
   * inside the pay transaction (database clock) and answers 409 `ORDER_EXPIRED`, never a payment.
   */
  async pay(
    orderId: string,
    request: PayOrderRequest,
    context: PayRequestContext,
  ): Promise<IdempotentResult<PayOrderResponse>> {
    const order = await this.lifecycle.findPayTarget(orderId, context.viewer);

    // A customer paying their own order is that customer. Whoever pays with the private link is a guest.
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

  /**
   * The pay transaction. The order row is locked first and stays locked through the provider call
   * until commit, so the expiry (a guarded update on the same row) cannot win while money is being
   * taken. Joins the idempotency transaction when there is one. An order that turned out to be
   * past its deadline is expired by `lockForPayment` and answers `{ expired: true }`.
   */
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

  /**
   * The one path every payment result takes, whether it came from the mock provider now or from a
   * provider webhook later. Call it inside the transaction that holds the order lock. A failure
   * records the attempt and leaves the order pending. A success records the attempt, marks the
   * order paid, consumes the coupon redemption, counts the completed order and writes the
   * confirmation outbox row, all in this one transaction.
   */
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
      variables: confirmationEmailVariables(paid.order, greetingNameOf(customer)),
      target: { type: 'order', id: order.id },
    });
    return { outcome: 'succeeded', reason: null, order: paid.order };
  }

  /** One page (50) of the logged in customer's payment attempts, newest first. */
  async listMine(principal: Principal, page = 1): Promise<PaymentListResponse> {
    if (principal.kind !== 'customer') throw new NotFoundError('Not found.');
    const rows = await this.repository.listForCustomer(
      principal.id,
      CUSTOMER_LIST_PAGE_SIZE + 1,
      (page - 1) * CUSTOMER_LIST_PAGE_SIZE,
    );
    const { items, hasMore } = takePage(rows);
    return { payments: items.map(toPaymentAttempt), hasMore };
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
