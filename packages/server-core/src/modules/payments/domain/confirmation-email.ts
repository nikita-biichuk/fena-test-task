import { formatMoney, orderReference, type Order } from '@fena-test-task/shared';

/** Every amount carries its currency sign, so a template never has to add one. */
export function confirmationEmailVariables(
  order: Order,
  customerName: string,
): Record<string, string> {
  const money = (minor: number) => formatMoney(minor, order.currency);
  const lines = order.lines
    .map((line) => `${line.quantity} x ${line.name}: ${money(line.totalMinor)} incl. VAT`)
    .join('\n');
  return {
    name: customerName,
    orderId: orderReference(order.id),
    currency: order.currency,
    lines,
    subtotal: money(order.subtotalMinor),
    discount: order.coupon
      ? `${money(order.discountMinor)} (coupon ${order.coupon.code})`
      : money(order.discountMinor),
    vat: money(order.vatMinor),
    total: money(order.totalMinor),
  };
}
