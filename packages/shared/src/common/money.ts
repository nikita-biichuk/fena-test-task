import type { Country, Currency } from '../catalog/customer';
import type { PriceList } from '../catalog/product';

/** The currency a country pays in. Orders support the UK in pounds and Ireland in euros. */
export const CURRENCY_BY_COUNTRY: Record<Country, Currency> = { GB: 'GBP', IE: 'EUR' };

/** VAT rates are kept in hundredths of a percent (20% is 2000), so the arithmetic stays integer. */
const RATE_POINTS_PER_PERCENT = 100;
const RATE_POINTS_DENOMINATOR = 100 * RATE_POINTS_PER_PERCENT;

/**
 * `amount * numerator / denominator` rounded half up, for whole non negative numbers. Uses
 * BigInt for the product, so a large line amount times a rate can never lose precision.
 */
export function mulDivHalfUp(amount: number, numerator: number, denominator: number): number {
  if (
    ![amount, numerator, denominator].every(Number.isSafeInteger) ||
    amount < 0 ||
    numerator < 0
  ) {
    throw new RangeError('Money arithmetic needs whole, non negative numbers.');
  }
  if (denominator <= 0) throw new RangeError('The denominator must be positive.');
  const product = BigInt(amount) * BigInt(numerator);
  const half = BigInt(denominator);
  return Number((product * 2n + half) / (half * 2n));
}

/** VAT on a net amount in minor units, rounded half up. `ratePercent` is such as 20 or 23. */
export function vatOf(netMinor: number, ratePercent: number): number {
  return mulDivHalfUp(
    netMinor,
    Math.round(ratePercent * RATE_POINTS_PER_PERCENT),
    RATE_POINTS_DENOMINATOR,
  );
}

/** A net amount with its VAT added, rounded half up to the minor unit. */
export function addVat(netMinor: number, ratePercent: number): number {
  return netMinor + vatOf(netMinor, ratePercent);
}

/** The price of a product in one currency, or `null` when it is not sold in that currency. */
export function priceIn(priceList: PriceList, currency: Currency): number | null {
  const price = currency === 'GBP' ? priceList.gbpMinor : priceList.eurMinor;
  return price ?? null;
}

/** Formats an amount of minor units for display, such as `£129.00` or `€149.00`. */
export function formatMoney(minor: number, currency: Currency): string {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(minor / 100);
}

/** An amount of minor units as plain decimal text with two places, such as `129.00` (no currency sign). */
export function formatMinorAmount(minor: number): string {
  return `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')}`;
}
