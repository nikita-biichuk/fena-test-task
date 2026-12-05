import { COUNTRIES, type Country } from '@fena-test-task/shared';
import { createLocalStore } from '@/shared/lib/local-store';

const DEFAULT_REGION: Country = 'GB';

/** It survives a reload. */
export const guestRegionStore = createLocalStore<Country>(
  'fena-test-task.region',
  (raw) => COUNTRIES.find((country) => country === raw) ?? null,
  DEFAULT_REGION,
);
