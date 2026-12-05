import { Injectable } from '@nestjs/common';
import {
  isUuid,
  type AdminOrderListQuery,
  type Currency,
  type ListPage,
  type Order,
  type OrderPaymentStatus,
} from '@fena-test-task/shared';
import { NotFoundError } from '../../infrastructure/errors';
import { toOrder } from './orders.mapper';
import { OrderListingRepository } from './order-listing.repository';
import { OrdersRepository, type OrderDashboardRows } from './orders.repository';

/** One row of the admin orders list. */
export interface AdminOrderSummary {
  id: string;
  customerId: string;
  customerEmail: string;
  status: OrderPaymentStatus;
  currency: Currency;
  totalMinor: number;
  itemCount: number;
  createdAt: Date;
  paidAt: Date | null;
}

/** An order as an admin sees it: the order, who owns it, and when it was paid. */
export interface AdminOrderView {
  order: Order;
  customerId: string;
  paidAt: Date | null;
}

/**
 * What an admin reads from orders: the list, one order, the dashboard numbers, and the two facts
 * other admin screens need (does a customer have a pending order, how many units pending orders
 * hold of a product). Reads only: orders change through `OrderLifecycleService` and `OrdersService`.
 */
@Injectable()
export class OrdersAdminService {
  constructor(
    private readonly repository: OrdersRepository,
    private readonly listing: OrderListingRepository,
  ) {}

  /** One page of orders, filtered by status, currency, created date and a search, sorted on the server. */
  async list(query: AdminOrderListQuery): Promise<ListPage<AdminOrderSummary>> {
    const { items, nextCursor, prevCursor } = await this.listing.listForAdmin(query);
    return {
      items: items.map((row) => ({
        id: row.id,
        customerId: row.customerId,
        customerEmail: row.customerEmail,
        status: row.paymentStatus as OrderPaymentStatus,
        currency: row.currency as Currency,
        totalMinor: row.totalMinor,
        itemCount: row.itemCount,
        createdAt: row.createdAt,
        paidAt: row.paidAt,
      })),
      nextCursor,
      prevCursor,
    };
  }

  /** One order with its lines and snapshots, whoever owns it. 404 when there is none. */
  async find(orderId: string): Promise<AdminOrderView> {
    const found = isUuid(orderId) ? await this.repository.findById(orderId) : undefined;
    if (!found) throw new NotFoundError('Order not found.');
    const lines = await this.repository.findLines(found.order.id);
    return {
      order: toOrder(found.order, lines, found.serverTime),
      customerId: found.order.customerId,
      paidAt: found.order.paidAt,
    };
  }

  /** The order numbers of the dashboard for the last `days` days (null is all time). */
  dashboard(days: number | null): Promise<OrderDashboardRows> {
    return this.repository.dashboard(days);
  }

  /** The customers, among these, who have a pending order. */
  async customersWithPendingOrder(customerIds: string[]): Promise<Set<string>> {
    return new Set(await this.repository.customerIdsWithPending(customerIds));
  }

  /** Whether the customer has a pending order. */
  async hasPendingOrder(customerId: string): Promise<boolean> {
    return (await this.repository.customerIdsWithPending([customerId])).length > 0;
  }

  /** How many units of each product pending orders hold right now (information for the stock screen). */
  pendingUnitsByProduct(productIds: string[]): Promise<Map<string, number>> {
    return this.repository.pendingUnitsByProduct(productIds);
  }
}
