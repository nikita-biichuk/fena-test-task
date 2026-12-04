import { Injectable } from '@nestjs/common';
import {
  isUuid,
  type AdminOrderListQuery,
  type DashboardRange,
  type Currency,
  type Order,
  type OrderPaymentStatus,
} from '@fena-test-task/shared';
import { NotFoundError } from '../errors';
import { toOrder } from './orders.mapper';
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

/** The window length in days of a dashboard range, or null for all time. */
export function rangeDays(range: DashboardRange): number | null {
  return range === '7d' ? 7 : range === '30d' ? 30 : null;
}

/**
 * What an admin reads from orders: the list, one order, the dashboard numbers, and the two facts
 * other admin screens need (does a customer have a pending order, how many units pending orders
 * hold of a product). Reads only: orders change through `OrderLifecycleService` and `OrdersService`.
 */
@Injectable()
export class OrdersAdminService {
  constructor(private readonly repository: OrdersRepository) {}

  /** One page of orders, filtered by status, currency, created date and a search, sorted on the server. */
  async list(query: AdminOrderListQuery): Promise<{ orders: AdminOrderSummary[]; total: number }> {
    const { rows, total } = await this.repository.listForAdmin(query);
    return {
      orders: rows.map((row) => ({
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
      total,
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

  /** The order numbers of the dashboard for a window. */
  dashboard(range: DashboardRange): Promise<OrderDashboardRows> {
    return this.repository.dashboard(rangeDays(range));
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
