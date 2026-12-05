import { Injectable, Logger } from '@nestjs/common';
import type { Order, OrderPaymentStatus } from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../../audit';
import type { Principal } from '../../auth';
import { CatalogService } from '../../catalog';
import { CouponsService } from '../../coupons';
import { CustomersService } from '../../customers';
import { DatabaseService, TransactionRunner } from '../../../infrastructure/database';
import { ConflictError, NotFoundError } from '../../../infrastructure/errors';
import { EXPIRY_SWEEPER_BATCH_SIZE } from '../domain/expiry';
import type { OrderViewer } from '../access/order-access';
import { OrderAccessService } from '../access/order-access.service';
import { OrderAlreadyPaidError, OrderExpiredError } from '../orders.errors';
import { toOrder } from '../orders.mapper';
import { OrdersRepository } from '../orders.repository';

/** An order locked for payment: what the payment needs, nothing more. */
export interface PayableOrder {
  id: string;
  customerId: string;
  currency: Order['currency'];
  totalMinor: number;
}

/** The order a payer or refund requester may act on: who owns it, nothing else. Never the stored row. */
export interface OrderTarget {
  id: string;
  customerId: string;
}

/**
 * An order locked for a refund: what the refund rules need, nothing more. `now` is the database
 * clock, the one `paidAt` was set by.
 */
export interface RefundableOrder {
  id: string;
  customerId: string;
  status: OrderPaymentStatus;
  currency: Order['currency'];
  totalMinor: number;
  paidAt: Date | null;
  now: Date;
}

/** An order that was just paid: the order as the customer sees it, and who owns it. */
export interface PaidOrder {
  order: Order;
  customerId: string;
}

/**
 * What an expiry attempt did: `expired` it, `skipped` it (paid, already expired, or gone), or the
 * order is `not_due` yet and the database clock still has `remainingMs` to run.
 */
export type ExpiryResult = 'expired' | 'skipped' | { status: 'not_due'; remainingMs: number };

/** What happened when the pay transaction asked for the order row. */
export type PaymentLock = { kind: 'payable'; order: PayableOrder } | { kind: 'expired' };

/** Who or what expired an order. */
export type ExpiryTrigger = 'job' | 'sweeper' | 'payment';

/** What one sweeper run did. */
export interface SweepResult {
  found: number;
  expired: number;
}

/**
 * The state changes of an order's payment status: pending to paid, pending to expired, and paid
 * to refunded. The first two are guarded updates on `pending`, and paying holds the order row lock
 * for the whole call, so when they race exactly one wins and the loser changes nothing. The
 * refund is a guarded update on `paid` under the same row lock. Lock order for anything that
 * touches an existing order: the order row first, then products in ascending ID order, then the
 * coupon redemption, then the customer.
 */
@Injectable()
export class OrderLifecycleService {
  private readonly logger = new Logger(OrderLifecycleService.name);

  constructor(
    private readonly repository: OrdersRepository,
    private readonly access: OrderAccessService,
    private readonly database: DatabaseService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
    private readonly catalog: CatalogService,
    private readonly coupons: CouponsService,
    private readonly customers: CustomersService,
  ) {}

  /** The order a viewer may pay (its owner, or the holder of its token), else 404. Answers who owns it, not the row. */
  async findPayTarget(orderId: string, viewer: OrderViewer): Promise<OrderTarget> {
    const { order } = await this.access.findViewable(orderId, viewer);
    return { id: order.id, customerId: order.customerId };
  }

  /** The order a customer may ask a refund for (its owner only: a private link is not enough), else 404. */
  async findRefundTarget(orderId: string, principal: Principal | undefined): Promise<OrderTarget> {
    const { order } = await this.access.findViewable(orderId, { principal, token: undefined });
    return { id: order.id, customerId: order.customerId };
  }

  /**
   * The email the order was placed with (a snapshot, never the customer's current address): where
   * every email about this order goes, the confirmation and the refund emails alike. 404 if gone.
   */
  async findEmail(orderId: string): Promise<string> {
    const found = await this.repository.findById(orderId);
    if (!found) throw new NotFoundError('Order not found.');
    return found.order.customerEmail;
  }

  /** The order as the customer sees it, read inside the caller's transaction. No access check: call it for an order already authorized. */
  readOrder(orderId: string): Promise<Order> {
    return this.access.readOrder(orderId);
  }

  /**
   * Locks the order row until the surrounding transaction ends and returns it if it is still
   * payable. Call it first inside the pay transaction and keep the transaction open through the
   * provider call: expiry cannot win while money is being taken. 409 when it is already paid or
   * expired. A pending order that is past its deadline by the database clock is expired right
   * here, through the same guarded path as the job (stock, coupon, counter and audit once), and
   * `{ kind: 'expired' }` comes back: the caller must stop and let the transaction commit, then
   * answer 409 `ORDER_EXPIRED`. Throwing would roll the expiry back.
   */
  async lockForPayment(orderId: string): Promise<PaymentLock> {
    if (!this.database.inTransaction) {
      throw new Error('An order can only be locked for payment inside a transaction.');
    }
    const order = await this.repository.lockById(orderId);
    if (!order) throw new NotFoundError('Order not found.');
    const status = order.paymentStatus as OrderPaymentStatus;
    // A refunded order was paid, so it is "already paid" as far as paying again goes.
    if (status === 'paid' || status === 'refunded') throw new OrderAlreadyPaidError();
    if (status === 'expired') throw new OrderExpiredError();
    if (await this.applyExpiry(orderId, 'payment')) return { kind: 'expired' };
    return {
      kind: 'payable',
      order: {
        id: order.id,
        customerId: order.customerId,
        currency: order.currency as Order['currency'],
        totalMinor: order.totalMinor,
      },
    };
  }

  /**
   * Locks the order row until the surrounding transaction ends and returns what the refund rules
   * need, whatever its status. Every refund flow that changes the order takes this lock first
   * (the order row, then the refund row, then products in ascending ID order). 404 if it is gone.
   */
  async lockForRefund(orderId: string): Promise<RefundableOrder> {
    if (!this.database.inTransaction) {
      throw new Error('An order can only be locked for a refund inside a transaction.');
    }
    const order = await this.repository.lockById(orderId);
    if (!order) throw new NotFoundError('Order not found.');
    return {
      id: order.id,
      customerId: order.customerId,
      status: order.paymentStatus as OrderPaymentStatus,
      currency: order.currency as Order['currency'],
      totalMinor: order.totalMinor,
      paidAt: order.paidAt,
      now: await this.repository.databaseNow(),
    };
  }

  /**
   * Marks the locked, paid order `refunded` and puts its stock back, in the caller's transaction,
   * and audits it. Everything else about the order stays as it was: the coupon redemption stays
   * `consumed`, and the customer's counters do not change (a refund is not an abandoned order).
   * Idempotent through the guard: a second call finds the order no longer paid and throws, so the
   * caller's transaction rolls back and nothing is added back twice.
   */
  async markRefunded(orderId: string, actor: AuditActor): Promise<void> {
    const row = await this.repository.markRefunded(orderId);
    // The caller holds the row lock and the refund row proves the order is paid, so this cannot
    // happen. If it does, roll the refund back rather than add stock back twice.
    if (!row) throw new ConflictError('The order is no longer paid.');
    const lines = await this.repository.findLines(orderId);
    await this.catalog.releaseStock(
      lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
    );
    await this.audit.record({
      action: 'order.refunded',
      actor,
      target: { type: 'order', id: orderId },
      metadata: { amountMinor: row.totalMinor, currency: row.currency },
    });
  }

  /**
   * Marks the locked order paid, consumes its coupon redemption, counts the completed order and
   * audits it, all in the caller's transaction. Returns the paid order for the confirmation email.
   */
  async markPaid(orderId: string, actor: AuditActor): Promise<PaidOrder> {
    const row = await this.repository.markPaid(orderId);
    // The caller holds the row lock, so this cannot happen. If it does, roll the payment back.
    if (!row) throw new ConflictError('The order is no longer pending.');
    await this.coupons.consumeForOrder(orderId);
    await this.customers.recordCompletedOrder(row.customerId);
    await this.audit.record({
      action: 'order.paid',
      actor,
      target: { type: 'order', id: orderId },
      metadata: { amountMinor: row.totalMinor, currency: row.currency },
    });
    const lines = await this.repository.findLines(orderId);
    return {
      order: toOrder(row, lines, await this.repository.databaseNow()),
      customerId: row.customerId,
    };
  }

  /**
   * Expires a pending order whose deadline has passed: one guarded update, then it releases the
   * stock and the coupon redemption, counts an abandoned order and audits it, in one transaction.
   * Idempotent: a paid or already expired order is left alone (`skipped`). An order that is not due
   * yet is left alone too and reported as `not_due` with the database's remaining milliseconds, so
   * a job that woke early can wait again.
   */
  async expire(orderId: string, trigger: ExpiryTrigger): Promise<ExpiryResult> {
    return this.transactions.run(async () => {
      if (await this.applyExpiry(orderId, trigger)) return 'expired';
      const remainingMs = await this.repository.msUntilDue(orderId);
      return remainingMs === undefined ? 'skipped' : { status: 'not_due', remainingMs };
    });
  }

  /**
   * The sweeper's work: expires pending orders past their deadline whose delayed job did not run
   * (Redis lost it, the worker was down). One failing order never stops the rest.
   */
  async expireOverdue(limit = EXPIRY_SWEEPER_BATCH_SIZE): Promise<SweepResult> {
    const ids = await this.repository.findOverdueIds(limit);
    let expired = 0;
    for (const id of ids) {
      try {
        if ((await this.expire(id, 'sweeper')) === 'expired') expired += 1;
      } catch (error) {
        this.logger.error(`Could not expire order ${id}: ${(error as Error).message}`);
      }
    }
    if (expired > 0) this.logger.warn(`The sweeper expired ${expired} overdue orders`);
    return { found: ids.length, expired };
  }

  /** The guarded expiry and everything that follows it. Run inside a transaction. True when it expired the order. */
  private async applyExpiry(orderId: string, trigger: ExpiryTrigger): Promise<boolean> {
    const row = await this.repository.markExpired(orderId);
    if (!row) return false;
    const lines = await this.repository.findLines(orderId);
    await this.catalog.releaseStock(
      lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
    );
    await this.coupons.releaseForOrder(orderId);
    await this.customers.recordAbandonedOrder(row.customerId);
    await this.audit.record({
      action: 'order.expired',
      actor: { type: 'system' },
      target: { type: 'order', id: orderId },
      metadata: { trigger },
    });
    return true;
  }
}
