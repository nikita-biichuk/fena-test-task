/** A short, readable order number: the first 8 characters of its ID. */
export function orderReference(orderId: string): string {
  return orderId.slice(0, 8).toUpperCase();
}
