import type { Currency } from '@fena-test-task/shared';

/** An amount in minor units in one currency, one row per currency. */
export interface CurrencyTotal {
  currency: Currency;
  totalMinor: number;
}

/** What was paid and refunded in one currency, and what is left. */
export interface CurrencyNet {
  currency: Currency;
  paidMinor: number;
  refundedMinor: number;
  netMinor: number;
}

/**
 * Paid minus refunded per currency, never summed across currencies. The paid currencies come
 * first in their order. A currency with refunds only (a window that saw a refund of an order
 * paid before it) is kept after them only when `keepRefundOnly` is set.
 */
export function netByCurrency(
  paid: readonly CurrencyTotal[],
  refunded: readonly CurrencyTotal[],
  options: { keepRefundOnly: boolean },
): CurrencyNet[] {
  const refundedBy = new Map(refunded.map((row) => [row.currency, row.totalMinor]));
  const paidCurrencies = new Set(paid.map((row) => row.currency));
  const rows = paid.map((row) => ({ currency: row.currency, paidMinor: row.totalMinor }));
  if (options.keepRefundOnly) {
    for (const row of refunded) {
      if (!paidCurrencies.has(row.currency)) rows.push({ currency: row.currency, paidMinor: 0 });
    }
  }
  return rows.map(({ currency, paidMinor }) => {
    const refundedMinor = refundedBy.get(currency) ?? 0;
    return { currency, paidMinor, refundedMinor, netMinor: paidMinor - refundedMinor };
  });
}
