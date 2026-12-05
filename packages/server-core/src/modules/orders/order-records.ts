import type { Quote } from '@fena-test-task/shared';
import type { UsableCoupon } from '../coupons';
import type { orderLines, orders } from './orders.schema';

/** The values of the order row to insert, from the fresh quote. Every amount is a snapshot. */
export function newOrderValues(input: {
  customerId: string;
  customerEmail: string;
  quote: Quote;
  coupon: UsableCoupon | null;
  accessTokenHash: string;
}): Omit<typeof orders.$inferInsert, 'expiresAt'> {
  const { quote, coupon } = input;
  return {
    customerId: input.customerId,
    customerEmail: input.customerEmail,
    currency: quote.currency,
    deliveryCountry: quote.country,
    vatRatePercent: String(quote.vatRatePercent),
    couponCode: coupon?.code ?? null,
    couponDiscountPercentage: coupon?.discountPercentage ?? null,
    couponCategory: coupon?.category ?? null,
    subtotalMinor: quote.subtotalMinor,
    discountMinor: quote.discountMinor,
    netMinor: quote.netMinor,
    vatMinor: quote.vatMinor,
    totalMinor: quote.totalMinor,
    accessTokenHash: input.accessTokenHash,
  };
}

/** The line rows to insert, in cart order, from the fresh quote. */
export function newLineValues(orderId: string, quote: Quote): (typeof orderLines.$inferInsert)[] {
  return quote.lines.map((line, position) => ({
    orderId,
    position,
    productId: line.productId,
    productName: line.name,
    category: line.category,
    unitPriceMinor: line.unitPriceMinor,
    quantity: line.quantity,
    subtotalMinor: line.subtotalMinor,
    discountMinor: line.discountMinor,
    netMinor: line.netMinor,
    vatMinor: line.vatMinor,
    totalMinor: line.totalMinor,
  }));
}
