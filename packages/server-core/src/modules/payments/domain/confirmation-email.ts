import { formatMinorAmount, orderReference, type Order } from '@fena-test-task/shared';

/**
 * The values of the `order_confirmation` template for a paid order: its lines, quantities,
 * discount, VAT, total and currency, all read from the order's stored snapshots. Amounts are plain
 * two place decimals and the currency is a separate variable, so an admin can word the template
 * freely. One line per order line, separated by line breaks.
 */
export function confirmationEmailVariables(
  order: Order,
  customerName: string,
): Record<string, string> {
  const lines = order.lines
    .map(
      (line) =>
        `${line.quantity} x ${line.name}: ${formatMinorAmount(line.totalMinor)} ${order.currency} incl. VAT`,
    )
    .join('\n');
  return {
    name: customerName,
    orderId: orderReference(order.id),
    currency: order.currency,
    lines,
    subtotal: formatMinorAmount(order.subtotalMinor),
    discount: order.coupon
      ? `${formatMinorAmount(order.discountMinor)} (coupon ${order.coupon.code})`
      : formatMinorAmount(order.discountMinor),
    vat: formatMinorAmount(order.vatMinor),
    total: formatMinorAmount(order.totalMinor),
  };
}
