import { Injectable } from '@nestjs/common';
import { orderReference, type AccountOverview, type CurrencyAmount } from '@fena-test-task/shared';
import { CustomerOrdersService } from '../orders';
import { RefundsService } from '../refunds';
import { CustomersService } from '../customers';
import { NotFoundError } from '../../infrastructure/errors';

/** The numbers of the Overview, for one customer. Each currency is kept apart, never summed. */
@Injectable()
export class AccountOverviewService {
  constructor(
    private readonly customers: CustomersService,
    private readonly orders: CustomerOrdersService,
    private readonly refunds: RefundsService,
  ) {}

  async overviewOf(customerId: string): Promise<AccountOverview> {
    const customer = await this.customers.findById(customerId);
    if (!customer) throw new NotFoundError('Not found.');
    const [overview, refunded, openRefundsCount] = await Promise.all([
      this.orders.overviewOf(customerId),
      this.refunds.refundedTotalsFor(customerId),
      this.refunds.countOpenFor(customerId),
    ]);
    const refundedBy = new Map(refunded.map((row) => [row.currency, row.totalMinor]));
    const spent: CurrencyAmount[] = overview.paid.byCurrency.map((row) => ({
      currency: row.currency,
      amountMinor: row.totalMinor - (refundedBy.get(row.currency) ?? 0),
    }));
    return {
      name: customer.name,
      paidOrdersCount: overview.paid.count,
      spent,
      openRefundsCount,
      pendingOrders: overview.paying.map((order) => ({
        id: order.id,
        number: orderReference(order.id),
        currency: order.currency,
        totalMinor: order.totalMinor,
        expiresAt: order.expiresAt.toISOString(),
      })),
      latestOrders: overview.latest,
      serverTime: overview.serverTime.toISOString(),
    };
  }
}
