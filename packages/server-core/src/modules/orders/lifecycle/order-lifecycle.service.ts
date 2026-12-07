import { Injectable, Logger } from '@nestjs/common';
import type { AuditMetadata, Order, OrderPaymentStatus } from '@fena-test-task/shared';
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
import {
  OrderAlreadyPaidError,
  OrderExpiredError,
  OrderNotPaidError,
  OrderNotPendingError,
} from '../orders.errors';
import { toOrder } from '../orders.mapper';
import { OrdersRepository } from '../orders.repository';
import type { OrderRow } from '../orders.schema';

export interface PayableOrder {
  id: string;
  customerId: string;
  currency: Order['currency'];
  totalMinor: number;
}

/** An order's ID and owner, never the stored row. */
interface OrderTarget {
  id: string;
  customerId: string;
}

/** `now` is the database clock, the one `paidAt` was set by. */
interface RefundableOrder {
  id: string;
  customerId: string;
  status: OrderPaymentStatus;
  currency: Order['currency'];
  totalMinor: number;
  paidAt: Date | null;
  now: Date;
}

export interface PaidOrder {
  order: Order;
  customerId: string;
}

/** `not_due` means the database clock still has `remainingMs` to run. */
type ExpiryResult = 'expired' | 'skipped' | { status: 'not_due'; remainingMs: number };

type PaymentLock = { kind: 'payable'; order: PayableOrder } | { kind: 'expired' };

type ExpiryTrigger = 'job' | 'sweeper' | 'payment' | 'admin';

/** A paid or refunded order, locked: the address its confirmation goes to is the snapshot on the row. */
interface ConfirmableOrder {
  id: string;
  customerId: string;
  email: string;
}

interface SweepResult {
  found: number;
  expired: number;
}

/** Owns the order status changes. */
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

  /** The ID and owner of an order the viewer may pay, not the stored row. */
  async findPayTarget(orderId: string, viewer: OrderViewer): Promise<OrderTarget> {
    const { order } = await this.access.findViewable(orderId, viewer);
    return { id: order.id, customerId: order.customerId };
  }

  /** Its owner only: a private link is not enough. */
  async findRefundTarget(orderId: string, principal: Principal | undefined): Promise<OrderTarget> {
    const { order } = await this.access.findViewable(orderId, { principal, token: undefined });
    return { id: order.id, customerId: order.customerId };
  }

  /** A snapshot, never the customer's current address: every email about the order goes there. */
  async findEmail(orderId: string): Promise<string> {
    const found = await this.repository.findById(orderId);
    if (!found) throw new NotFoundError('Order not found.');
    return found.order.customerEmail;
  }

  /** No access check: call it for an order already authorized. */
  readOrder(orderId: string): Promise<Order> {
    return this.access.readOrder(orderId);
  }

  /** Locks the order for payment; a due pending order is expired here instead. */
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
    // Returned, not thrown: the caller commits the expiry, then answers 409; a throw would undo it.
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

  /** Takes the order lock every refund flow starts with, before the refund row and products. */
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

  // A refund is not an abandoned order, so the coupon stays `consumed` and the counters stay;
  // a second call finds the order no longer paid and throws, so nothing is added back twice.
  async markRefunded(orderId: string, actor: AuditActor): Promise<void> {
    const row = await this.repository.markRefunded(orderId);
    // The caller holds the row lock and the refund row proves the order is paid, so this cannot
    // happen. If it does, roll the refund back rather than add stock back twice.
    if (!row) throw new ConflictError('The order is no longer paid.');
    await this.releaseOrderStock(orderId);
    await this.audit.record({
      action: 'order.refunded',
      actor,
      target: { type: 'order', id: orderId },
      metadata: { amountMinor: row.totalMinor, currency: row.currency },
    });
  }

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

  /** Expires a due pending order. */
  async expire(orderId: string, trigger: ExpiryTrigger): Promise<ExpiryResult> {
    return this.transactions.run(async () => {
      if (await this.applyExpiry(orderId, trigger)) return 'expired';
      const remainingMs = await this.repository.msUntilDue(orderId);
      return remainingMs === undefined ? 'skipped' : { status: 'not_due', remainingMs };
    });
  }

  /**
   * An admin closes a pending order now, for example at the customer's request: the order row is
   * locked first (a payment in flight finishes first, then this is refused), then stock, the
   * redemption and the customer counter follow in the usual lock order.
   */
  async expireByAdmin(orderId: string, actor: AuditActor): Promise<void> {
    await this.transactions.run(async () => {
      const before = await this.repository.lockById(orderId);
      if (!before) throw new NotFoundError('Order not found.');
      const row = await this.repository.markExpiredNow(orderId);
      if (!row) throw new OrderNotPendingError(before.paymentStatus);
      await this.finishExpiry(row, actor, {
        trigger: 'admin',
        changes: { status: { from: before.paymentStatus, to: row.paymentStatus } },
      });
    });
  }

  /**
   * Locks a paid or refunded order for a new confirmation. The deletion of its customer waits for
   * this lock (and this waits for it), so the address read here is never one about to be erased.
   */
  async lockForConfirmation(orderId: string): Promise<ConfirmableOrder> {
    if (!this.database.inTransaction) {
      throw new Error('An order can only be locked for a confirmation inside a transaction.');
    }
    const order = await this.repository.lockById(orderId);
    if (!order) throw new NotFoundError('Order not found.');
    if (order.paymentStatus !== 'paid' && order.paymentStatus !== 'refunded') {
      throw new OrderNotPaidError(order.paymentStatus);
    }
    return { id: order.id, customerId: order.customerId, email: order.customerEmail };
  }

  /** One failing order never stops the rest. */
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

  private async releaseOrderStock(orderId: string): Promise<void> {
    const lines = await this.repository.findLines(orderId);
    await this.catalog.releaseStock(
      lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
    );
  }

  private async applyExpiry(orderId: string, trigger: ExpiryTrigger): Promise<boolean> {
    const row = await this.repository.markExpired(orderId);
    if (!row) return false;
    await this.finishExpiry(row, { type: 'system' }, { trigger });
    return true;
  }

  private async finishExpiry(
    row: OrderRow,
    actor: AuditActor,
    metadata: AuditMetadata,
  ): Promise<void> {
    await this.releaseOrderStock(row.id);
    await this.coupons.releaseForOrder(row.id);
    await this.customers.recordAbandonedOrder(row.customerId);
    await this.audit.record({
      action: 'order.expired',
      actor,
      target: { type: 'order', id: row.id },
      metadata,
    });
  }
}
