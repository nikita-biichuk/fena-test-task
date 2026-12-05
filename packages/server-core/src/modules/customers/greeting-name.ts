/** What an email calls a customer whose row is gone, so an email is never skipped for it. */
const FALLBACK_GREETING_NAME = 'customer';

/** The name an email greets a customer with: their name, else a plain "customer". */
export function greetingNameOf(customer: { name: string } | null | undefined): string {
  return customer?.name ?? FALLBACK_GREETING_NAME;
}
