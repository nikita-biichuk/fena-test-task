/** `.invalid` is reserved (RFC 2606), so this address can never receive mail; the ID keeps it unique. */
export function deletedCustomerEmail(customerId: string): string {
  return `deleted-${customerId.toLowerCase()}@deleted.invalid`;
}
