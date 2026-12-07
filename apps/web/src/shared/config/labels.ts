import type { Country, Currency, EmailType, ProductCategory } from '@fena-test-task/shared';

export const COUNTRY_LABELS: Record<Country, string> = {
  GB: 'United Kingdom',
  IE: 'Ireland',
};

export const CURRENCY_LABELS: Record<Currency, string> = {
  GBP: 'Pound sterling (GBP, £)',
  EUR: 'Euro (EUR, €)',
};

export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  GBP: '£',
  EUR: '€',
};

export const PRODUCT_CATEGORY_LABELS: Record<ProductCategory, string> = {
  furniture: 'Furniture',
  electronics: 'Electronics',
};

export const EMAIL_TYPE_LABELS: Record<EmailType, string> = {
  test: 'Test email',
  magic_link: 'Login link',
  order_confirmation: 'Order confirmation',
  refund_completed: 'Refund completed',
  refund_rejected: 'Refund rejected',
  account_suspended: 'Account suspended notice',
  support_ticket_received: 'Support ticket received',
};
