import { createHash } from 'node:crypto';
import type { Country, Currency } from '@fena-test-task/shared';

/** What a customer confirms when they accept a quote. */
export interface FingerprintInput {
  currency: Currency;
  country: Country;
  vatRatePercent: number;
  /** The coupon code, or `null` for none. */
  couponCode: string | null;
  lines: readonly { productId: string; quantity: number; unitPriceMinor: number }[];
  discountMinor: number;
  totalMinor: number;
}

/**
 * A SHA-256 hash of everything the customer sees and agrees to: the lines, quantities, unit
 * prices, VAT rate, coupon, discount and total (and the currency and country they were worked out
 * in). The lines are sorted by product, so the cart order does not matter. A changed price plus a
 * dropped coupon cannot produce the same hash, which a bare total could.
 */
export function quoteFingerprint(input: FingerprintInput): string {
  const lines = [...input.lines]
    .sort((a, b) => (a.productId < b.productId ? -1 : a.productId > b.productId ? 1 : 0))
    .map((line) => [line.productId, line.quantity, line.unitPriceMinor]);
  const canonical = JSON.stringify([
    'quote-v1',
    input.currency,
    input.country,
    input.vatRatePercent,
    input.couponCode,
    lines,
    input.discountMinor,
    input.totalMinor,
  ]);
  return createHash('sha256').update(canonical).digest('hex');
}
