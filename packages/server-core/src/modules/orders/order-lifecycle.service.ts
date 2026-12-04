import { Injectable, Logger } from '@nestjs/common';
import type { Order, OrderPaymentStatus } from '@fena-test-task/shared';
import { AuditService, type AuditActor } from '../audit';
import { CatalogService } from '../catalog';
import { CouponsService } from '../coupons';
import { CustomersService } from '../customers';
import { DatabaseService, TransactionRunner } from '../database';
import { ConflictError, NotFoundError } from '../errors';
import { EXPIRY_SWEEPER_BATCH_SIZE } from './domain/expiry';
import { assertViewable, isUuid, type OrderViewer } from './order-access';
import { OrderAlreadyPaidError, OrderExpiredError } from './orders.errors';
import { toOrder } from './orders.mapper';
import { OrdersRepository, type OrderWithClock } from './orders.repository';

/** An order locked for payment: what the payment needs, nothing more. */
export interface PayableOrder {
  id: string;
  customerId: string;
  currency: Order['currency'];
  totalMinor: number;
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
 * The state changes of an order's payment status: pending to paid, and pending to expired. Both
 * are guarded updates on `pending`, and paying holds the order row lock for the whole call, so
 * when they race exactly one wins and the loser changes nothing. Lock order for anything that
 * touches an existing order: the order row first, then products in ascending ID order, then the
 * coupon redemption, then the customer.
 */
@Injectable()
export class OrderLifecycleService {
  private readonly logger = new Logger(OrderLifecycleService.name);

  constructor(
    private readonly repository: OrdersRepository,
    private readonly database: DatabaseService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
    private readonly catalog: CatalogService,
    private readonly coupons: CouponsService,
    private readonly customers: CustomersService,
  ) {}

  /** Finds an order the viewer may use (its owner, or the holder of its token), else 404. */
  async findViewable(orderId: string, viewer: OrderViewer): Promise<OrderWithClock> {
    const found = isUuid(orderId) ? await this.repository.findById(orderId) : undefined;
    if (!found) throw new NotFoundError('Order not found.');
    assertViewable(found.order, viewer);
    return found;
  }

  /** The order as the customer sees it, read inside the caller's transaction. No access check: call it for an order already authorized. */
  async readOrder(orderId: string): Promise<Order> {
    const found = await this.repository.findById(orderId);
    if (!found) throw new NotFoundError('Order not found.');
    return toOrder(found.order, await this.repository.findLines(orderId), found.serverTime);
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
    if (status === 'paid') throw new OrderAlreadyPaidError();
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
