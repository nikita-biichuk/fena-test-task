import type { Country, Currency, EmailType, ProductCategory } from '@fena-test-task/shared';

/** Readable names for the delivery countries a customer can have. */
export const COUNTRY_LABELS: Record<Country, string> = {
  GB: 'United Kingdom',
  IE: 'Ireland',
};

/** Readable names for the order currencies. */
export const CURRENCY_LABELS: Record<Currency, string> = {
  GBP: 'Pound sterling (GBP, £)',
  EUR: 'Euro (EUR, €)',
};

/** Short names for the header: the currency with its symbol. */
export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  GBP: '£',
  EUR: '€',
};

/** What each product category is called on screen. */
export const PRODUCT_CATEGORY_LABELS: Record<ProductCategory, string> = {
  furniture: 'Furniture',
  electronics: 'Electronics',
};

/** What each email type is called on screen. */
export const EMAIL_TYPE_LABELS: Record<EmailType, string> = {
  test: 'Test email',
  magic_link: 'Login link',
  order_confirmation: 'Order confirmation',
  refund_completed: 'Refund completed',
  refund_rejected: 'Refund rejected',
};
