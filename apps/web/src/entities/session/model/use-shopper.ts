import { useSyncExternalStore } from 'react';
import { CURRENCY_BY_COUNTRY, type Country, type Currency } from '@fena-test-task/shared';
import { guestRegionStore } from './guest-region';
import { useSessionUser } from './use-session-user';

/** Who is shopping and in which currency and country prices are shown. */
export interface Shopper {
  /** `loading` until the session is known, so a page never fetches prices for the wrong person. */
  status: 'loading' | 'ready';
  /** A logged in customer, or anyone else (visitors and admins shop as guests). */
  kind: 'customer' | 'guest';
  country: Country;
  currency: Currency;
  /** Only a guest picks a region. A customer always sees their own. */
  canChooseRegion: boolean;
  /** Sets a guest's region. Does nothing for a customer. */
  chooseRegion: (country: Country) => void;
}

/**
 * The region and currency prices are shown in: the logged in customer's own, otherwise the
 * guest's pick (GB by default), which is remembered across reloads.
 */
export function useShopper(): Shopper {
  const { status, user } = useSessionUser();
  const guestCountry = useSyncExternalStore(guestRegionStore.subscribe, guestRegionStore.get);
  const customer = user?.kind === 'customer' ? user : null;
  const country = customer ? customer.deliveryCountry : guestCountry;
  return {
    status: status === 'loading' ? 'loading' : 'ready',
    kind: customer ? 'customer' : 'guest',
    country,
    currency: customer ? customer.orderCurrency : CURRENCY_BY_COUNTRY[guestCountry],
    canChooseRegion: !customer,
    chooseRegion: (next) => {
      if (!customer) guestRegionStore.set(next);
    },
  };
}
