import { Injectable } from '@nestjs/common';
import {
  isUuid,
  type AdminOrderListQuery,
  type Currency,
  type ListPage,
  type Order,
  type OrderPaymentStatus,
} from '@fena-test-task/shared';
import { NotFoundError } from '../../../infrastructure/errors';
import { toOrder } from '../orders.mapper';
import { OrderListingRepository } from './order-listing.repository';
import { OrdersRepository, type OrderDashboardRows } from '../orders.repository';

interface AdminOrderSummary {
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

interface AdminOrderView {
  order: Order;
  customerId: string;
  paidAt: Date | null;
}

/** Reads only: orders change through `OrderLifecycleService` and `OrdersService`. */
@Injectable()
export class OrdersAdminService {
  constructor(
    private readonly repository: OrdersRepository,
    private readonly listing: OrderListingRepository,
  ) {}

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

  /** Any customer's order, for the admin. */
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

  dashboard(days: number | null): Promise<OrderDashboardRows> {
    return this.repository.dashboard(days);
  }

  async customersWithPendingOrder(customerIds: string[]): Promise<Set<string>> {
    return new Set(await this.repository.customerIdsWithPending(customerIds));
  }

  async hasPendingOrder(customerId: string): Promise<boolean> {
    return (await this.repository.customerIdsWithPending([customerId])).length > 0;
  }

  pendingUnitsByProduct(productIds: string[]): Promise<Map<string, number>> {
    return this.repository.pendingUnitsByProduct(productIds);
  }
}
