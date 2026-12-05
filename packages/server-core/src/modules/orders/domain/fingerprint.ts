import { createHash } from 'node:crypto';
import type { Country, Currency } from '@fena-test-task/shared';

export interface FingerprintInput {
  currency: Currency;
  country: Country;
  vatRatePercent: number;
  couponCode: string | null;
  lines: readonly { productId: string; quantity: number; unitPriceMinor: number }[];
  discountMinor: number;
  totalMinor: number;
}

/**
 * The lines are sorted by product, so the cart order does not matter. A changed price plus a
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
