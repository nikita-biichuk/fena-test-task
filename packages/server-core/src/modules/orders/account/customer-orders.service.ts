import { Injectable } from '@nestjs/common';
import { isUuid, OVERVIEW_LATEST_ORDERS, type OrderSummary } from '@fena-test-task/shared';
import { assertOwnedBy, type Principal } from '../../auth';
import { DatabaseService } from '../../../infrastructure/database';
import { OrderListingRepository } from '../listing/order-listing.repository';
import { OrdersRepository } from '../orders.repository';
import { toOrderSummary } from '../orders.mapper';
import {
  CustomerOrdersRepository,
  type PaidTotals,
  type PendingOrderRow,
} from './customer-orders.repository';

/** What the Overview needs from orders, for one customer. */
export interface CustomerOrdersOverview {
  paid: PaidTotals;
  paying: PendingOrderRow[];
  latest: OrderSummary[];
  serverTime: Date;
}

/** What the account area, a deletion and the admin customer pages need from the orders of customers. */
@Injectable()
export class CustomerOrdersService {
  constructor(
    private readonly repository: CustomerOrdersRepository,
    private readonly listing: OrderListingRepository,
    private readonly orders: OrdersRepository,
    private readonly database: DatabaseService,
  ) {}

  /**
   * Locks every order of the customer, in ascending ID order, before the customer row is locked:
   * payment and refund flows lock their order first, so this order cannot deadlock with them.
   * Answers the order IDs, which a deletion needs to find the emails about them.
   */
  async lockAll(customerId: string): Promise<string[]> {
    if (!this.database.inTransaction) {
      throw new Error('The orders of a customer can only be locked inside a transaction.');
    }
    return this.repository.lockAll(customerId);
  }

  /** The one ownership check for a record that refers to an order: another customer's order is a 404, like any other. */
  async assertOwnedBy(orderId: string, principal: Principal): Promise<void> {
    const found = isUuid(orderId) ? await this.orders.findById(orderId) : undefined;
    assertOwnedBy(found?.order, principal, 'Order not found.');
  }

  /** The order that waits for payment longest first, or null. */
  async findPendingId(customerId: string): Promise<string | null> {
    return (await this.repository.findPendingId(customerId)) ?? null;
  }

  /** Which of these customers have an order waiting for payment. */
  async customersWithPending(customerIds: string[]): Promise<Set<string>> {
    return new Set(await this.repository.pendingCustomerIds(customerIds));
  }

  /** The snapshot is personal data: a deletion replaces it, the amounts stay. */
  anonymiseEmails(customerId: string, email: string): Promise<void> {
    return this.repository.setEmail(customerId, email);
  }

  async overviewOf(customerId: string): Promise<CustomerOrdersOverview> {
    const [paid, paying, latest, serverTime] = await Promise.all([
      this.repository.paidTotals(customerId),
      this.repository.listPaying(customerId),
      this.listing.listForCustomer(customerId, { limit: OVERVIEW_LATEST_ORDERS }),
      this.orders.databaseNow(),
    ]);
    return { paid, paying, latest: latest.items.map(toOrderSummary), serverTime };
  }
}
