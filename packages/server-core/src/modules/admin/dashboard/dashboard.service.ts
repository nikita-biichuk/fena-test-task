import { Injectable } from '@nestjs/common';
import { CURRENCIES, type DashboardRange, type DashboardResponse } from '@fena-test-task/shared';
import { OutboxService } from '../../notifications';
import { OrdersAdminService } from '../../orders';
import { netByCurrency, RefundsService } from '../../refunds';

const rangeDays = (range: DashboardRange): number | null =>
  range === '7d' ? 7 : range === '30d' ? 30 : null;

const ratio = (part: number, whole: number): number | null => (whole === 0 ? null : part / whole);

/** Every number comes from a database query over the window, never from the browser. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly orders: OrdersAdminService,
    private readonly refunds: RefundsService,
    private readonly outbox: OutboxService,
  ) {}

  async dashboard(range: DashboardRange): Promise<DashboardResponse> {
    const days = rangeDays(range);
    const [orders, refunded, failedEmails] = await Promise.all([
      this.orders.dashboard(days),
      this.refunds.refundedTotals(days),
      this.outbox.countFailed(),
    ]);

    // Conversion: paid over paid plus expired, among orders created in the window.
    const paid = orders.byStatus.paid + orders.byStatus.refunded;
    const expired = orders.byStatus.expired;

    // Revenue per currency, never summed across currencies: paid minus refunded in the window.
    // A refund in the window may belong to an order paid before it, so a refund only currency stays.
    const revenue = netByCurrency(orders.paidTotals, refunded, { keepRefundOnly: true }).sort(
      (a, b) => CURRENCIES.indexOf(a.currency) - CURRENCIES.indexOf(b.currency),
    );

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
