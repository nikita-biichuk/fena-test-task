import type { Country, Currency } from '@fena-test-task/shared';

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
