import type { Country, Currency, OrderTotals, PricedLine, Quote } from '@fena-test-task/shared';
import { quoteFingerprint } from './fingerprint';

interface QuoteInput {
  currency: Currency;
  country: Country;
  vatRatePercent: number;
  coupon: NonNullable<Quote['coupon']> | null;
  lines: PricedLine[];
  totals: OrderTotals;
}

export function buildQuote(input: QuoteInput): Quote {
  const { currency, country, vatRatePercent, coupon, lines, totals } = input;
  return {
    currency,
    country,
    vatRatePercent,
    coupon: coupon
      ? {
          code: coupon.code,
          discountPercentage: coupon.discountPercentage,
          category: coupon.category,
        }
      : null,
    lines,
    ...totals,
    fingerprint: quoteFingerprint({
      currency,
      country,
      vatRatePercent,
      couponCode: coupon?.code ?? null,
      lines,
      discountMinor: totals.discountMinor,
      totalMinor: totals.totalMinor,
    }),
  };
}
