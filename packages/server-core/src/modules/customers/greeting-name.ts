const FALLBACK_GREETING_NAME = 'customer';

export function greetingNameOf(customer: { name: string } | null | undefined): string {
  return customer?.name ?? FALLBACK_GREETING_NAME;
}
