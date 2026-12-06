import { Injectable } from '@nestjs/common';
import { orderReference, type AccountOverview } from '@fena-test-task/shared';
import { CustomerOrdersService } from '../orders';
import { netByCurrency, RefundsService } from '../refunds';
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
    // A refund always has a paid order in its currency, so a refund only currency cannot occur.
    const spent = netByCurrency(overview.paid.byCurrency, refunded, { keepRefundOnly: false }).map(
      ({ currency, netMinor }) => ({ currency, amountMinor: netMinor }),
    );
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
