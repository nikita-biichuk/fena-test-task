import {
  mulDivHalfUp,
  vatOf,
  type OrderTotals,
  type PricedLine,
  type ProductCategory,
} from '@fena-test-task/shared';

/** One cart line with the unit price the server found for the customer's currency. */
export interface PricingLine {
  productId: string;
  name: string;
  category: ProductCategory | null;
  /** Unit price excluding VAT, in minor units. */
  unitPriceMinor: number;
  quantity: number;
}

/** The coupon facts pricing needs. */
export interface PricingCoupon {
  discountPercentage: number;
  /** `null` applies to every line, otherwise only to lines of this category. */
  category: ProductCategory | null;
}

/** Everything the price of an order is worked out from. */
export interface PricingInput {
  lines: readonly PricingLine[];
  vatRatePercent: number;
  coupon: PricingCoupon | null;
}

/** The priced lines and the totals that are the sum of them. */
export interface PricedOrder {
  lines: PricedLine[];
  totals: OrderTotals;
}

/** True when the coupon applies to this line. */
export function couponAppliesTo(coupon: PricingCoupon, category: ProductCategory | null): boolean {
  return coupon.category === null || coupon.category === category;
}

/**
 * Prices an order in integer minor units. For each line: the subtotal is unit price times
 * quantity, the discount (only on lines the coupon applies to) is taken off the subtotal, and VAT
 * is charged on what is left (so the discount comes before VAT). Every amount is rounded half up
 * on its own line and the order totals are plain sums of the lines. The line total is
 * authoritative: it can differ by a penny from the displayed unit price times quantity.
 */
export function priceOrder(input: PricingInput): PricedOrder {
  const lines = input.lines.map((line): PricedLine => {
    if (!Number.isSafeInteger(line.unitPriceMinor) || line.unitPriceMinor < 0) {
      throw new RangeError(`Unit price of ${line.name} must be whole minor units.`);
    }
    if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) {
      throw new RangeError(`Quantity of ${line.name} must be a whole number of at least 1.`);
    }
    const subtotalMinor = line.unitPriceMinor * line.quantity;
    if (!Number.isSafeInteger(subtotalMinor)) {
      throw new RangeError(`The amount of ${line.name} is too large.`);
    }
    const discountMinor =
      input.coupon && couponAppliesTo(input.coupon, line.category)
        ? mulDivHalfUp(subtotalMinor, input.coupon.discountPercentage, 100)
        : 0;
    const netMinor = subtotalMinor - discountMinor;
    const vatMinor = vatOf(netMinor, input.vatRatePercent);
    return {
      productId: line.productId,
      name: line.name,
      category: line.category,
      unitPriceMinor: line.unitPriceMinor,
      quantity: line.quantity,
      subtotalMinor,
      discountMinor,
      netMinor,
      vatMinor,
      totalMinor: netMinor + vatMinor,
    };
  });

  const sum = (pick: (line: PricedLine) => number): number =>
    lines.reduce((total, line) => total + pick(line), 0);
  return {
    lines,
    totals: {
      subtotalMinor: sum((line) => line.subtotalMinor),
      discountMinor: sum((line) => line.discountMinor),
      netMinor: sum((line) => line.netMinor),
      vatMinor: sum((line) => line.vatMinor),
      totalMinor: sum((line) => line.totalMinor),
    },
  };
}
