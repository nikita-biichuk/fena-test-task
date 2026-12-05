import type {
  Order,
  OrderPaymentStatus,
  OrderSummary,
  PricedLine,
  ProductCategory,
  Country,
  Currency,
} from '@fena-test-task/shared';
import type { OrderSummaryRow } from './admin-reads/order-listing.repository';
import type { OrderLineRow, OrderRow } from './orders.schema';

function toPricedLine(row: OrderLineRow): PricedLine {
  return {
    productId: row.productId,
    name: row.productName,
    category: row.category as ProductCategory | null,
    icon: row.icon,
    unitPriceMinor: row.unitPriceMinor,
    quantity: row.quantity,
    subtotalMinor: row.subtotalMinor,
    discountMinor: row.discountMinor,
    netMinor: row.netMinor,
    vatMinor: row.vatMinor,
    totalMinor: row.totalMinor,
  };
}

/** Builds the API order from the snapshot columns only. */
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
