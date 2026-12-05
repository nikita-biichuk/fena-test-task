import { COUNTRIES, type Country } from '@fena-test-task/shared';
import { createLocalStore } from '@/shared/lib/local-store';

/** The default region of a guest. */
export const DEFAULT_REGION: Country = 'GB';

/** The country a guest picked in the header. It survives a reload. */
export const guestRegionStore = createLocalStore<Country>(
  'fena-test-task.region',
  (raw) => COUNTRIES.find((country) => country === raw) ?? null,
  DEFAULT_REGION,
);
