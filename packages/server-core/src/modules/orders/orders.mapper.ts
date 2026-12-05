import type {
  Order,
  OrderPaymentStatus,
  OrderSummary,
  PricedLine,
  ProductCategory,
  Country,
  Currency,
} from '@fena-test-task/shared';
import type { OrderSummaryRow } from './order-listing.repository';
import type { OrderLineRow, OrderRow } from './orders.schema';

/** Maps a stored line to the shape the customer sees. */
export function toPricedLine(row: OrderLineRow): PricedLine {
  return {
    productId: row.productId,
    name: row.productName,
    category: row.category as ProductCategory | null,
    unitPriceMinor: row.unitPriceMinor,
    quantity: row.quantity,
    subtotalMinor: row.subtotalMinor,
    discountMinor: row.discountMinor,
    netMinor: row.netMinor,
    vatMinor: row.vatMinor,
    totalMinor: row.totalMinor,
  };
}

/** Maps a stored order and its lines to the order the customer sees. Reads the snapshots only. */
export function toOrder(row: OrderRow, lines: OrderLineRow[], serverTime: Date): Order {
  return {
    id: row.id,
    status: row.paymentStatus as OrderPaymentStatus,
    email: row.customerEmail,
    currency: row.currency as Currency,
    country: row.deliveryCountry as Country,
    vatRatePercent: Number(row.vatRatePercent),
    coupon:
      row.couponCode !== null && row.couponDiscountPercentage !== null
        ? {
            code: row.couponCode,
            discountPercentage: row.couponDiscountPercentage,
            category: row.couponCategory as ProductCategory | null,
          }
        : null,
    lines: lines.map(toPricedLine),
    subtotalMinor: row.subtotalMinor,
    discountMinor: row.discountMinor,
    netMinor: row.netMinor,
    vatMinor: row.vatMinor,
    totalMinor: row.totalMinor,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    serverTime: serverTime.toISOString(),
  };
}

/** Maps a row of the order list. */
export function toOrderSummary(row: OrderSummaryRow): OrderSummary {
  return {
    id: row.id,
    status: row.paymentStatus as OrderPaymentStatus,
    currency: row.currency as Currency,
    totalMinor: row.totalMinor,
    itemCount: row.itemCount,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  };
}
