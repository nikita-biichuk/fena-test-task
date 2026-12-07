import { COUNTRY_NAMES, formatMoney, orderReference, type Order } from '@fena-test-task/shared';

/** The order page. A guest has no private link here (it is never stored), so the page asks them to log in. */
export function orderPageUrl(webOrigin: string, orderId: string): string {
  return `${webOrigin}/orders/${orderId}`;
}

/** Every amount carries its currency sign, so a template never has to add one. */
export function confirmationEmailVariables(
  order: Order,
  customerName: string,
  webOrigin: string,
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
    vatRatePercent: String(order.vatRatePercent),
    deliveryCountry: COUNTRY_NAMES[order.country],
    total: money(order.totalMinor),
    orderUrl: orderPageUrl(webOrigin, order.id),
  };
}
