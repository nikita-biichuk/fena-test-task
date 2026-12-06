import { describe, expect, it } from 'vitest';
import { netByCurrency } from './net-by-currency';

describe('netByCurrency', () => {
  it('subtracts the refunds of each currency from what was paid in it', () => {
    const net = netByCurrency(
      [
        { currency: 'GBP', totalMinor: 5000 },
        { currency: 'EUR', totalMinor: 2000 },
      ],
      [{ currency: 'EUR', totalMinor: 500 }],
      { keepRefundOnly: false },
    );
    expect(net).toEqual([
      { currency: 'GBP', paidMinor: 5000, refundedMinor: 0, netMinor: 5000 },
      { currency: 'EUR', paidMinor: 2000, refundedMinor: 500, netMinor: 1500 },
    ]);
  });

  it('drops a currency with refunds only unless asked to keep it', () => {
    const refunded = [{ currency: 'EUR' as const, totalMinor: 700 }];
    expect(netByCurrency([], refunded, { keepRefundOnly: false })).toEqual([]);
    expect(netByCurrency([], refunded, { keepRefundOnly: true })).toEqual([
      { currency: 'EUR', paidMinor: 0, refundedMinor: 700, netMinor: -700 },
    ]);
  });

  it('keeps a paid currency that has no refunds', () => {
    expect(
      netByCurrency([{ currency: 'GBP', totalMinor: 100 }], [], { keepRefundOnly: true }),
    ).toEqual([{ currency: 'GBP', paidMinor: 100, refundedMinor: 0, netMinor: 100 }]);
  });
});
