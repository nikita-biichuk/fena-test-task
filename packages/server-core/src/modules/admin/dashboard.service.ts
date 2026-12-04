import { Injectable } from '@nestjs/common';
import {
  CURRENCIES,
  type Currency,
  type DashboardRange,
  type DashboardResponse,
} from '@fena-test-task/shared';
import { OutboxService } from '../notifications';
import { OrdersAdminService, rangeDays } from '../orders';
import { RefundsService } from '../refunds';

const ratio = (part: number, whole: number): number | null => (whole === 0 ? null : part / whole);

/**
 * The dashboard numbers, put together from the modules that own the data: orders (by status, paid
 * and refunded counts, paid totals), refunds (what was refunded) and the outbox (failed emails).
 * Every number comes from a database query over the window, never from the browser.
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly orders: OrdersAdminService,
    private readonly refunds: RefundsService,
    private readonly outbox: OutboxService,
  ) {}

  async dashboard(range: DashboardRange): Promise<DashboardResponse> {
    const [orders, refunded, failedEmails] = await Promise.all([
      this.orders.dashboard(range),
      this.refunds.refundedTotals(rangeDays(range)),
      this.outbox.countFailed(),
    ]);

    // Conversion: paid over paid plus expired, among orders created in the window. A refunded order was paid.
    const paid = orders.byStatus.paid + orders.byStatus.refunded;
    const expired = orders.byStatus.expired;

    // Revenue per currency, never summed across currencies: paid in the window minus refunded in the window.
    const paidBy = new Map<Currency, number>(
      orders.paidTotals.map((row) => [row.currency, row.totalMinor]),
    );
    const refundedBy = new Map<Currency, number>(
      refunded.map((row) => [row.currency, row.totalMinor]),
    );
    const revenue = CURRENCIES.filter(
      (currency) => paidBy.has(currency) || refundedBy.has(currency),
    ).map((currency) => {
      const paidMinor = paidBy.get(currency) ?? 0;
      const refundedMinor = refundedBy.get(currency) ?? 0;
      return { currency, paidMinor, refundedMinor, netMinor: paidMinor - refundedMinor };
    });

    return {
      range,
      ordersByStatus: orders.byStatus,
      conversion: { paid, expired, rate: ratio(paid, paid + expired) },
      refundRate: {
        refunded: orders.paidInWindow.refunded,
        paid: orders.paidInWindow.paid,
        rate: ratio(orders.paidInWindow.refunded, orders.paidInWindow.paid),
      },
      failedEmails,
      revenue,
    };
  }
}
