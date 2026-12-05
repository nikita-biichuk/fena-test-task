import { useSyncExternalStore } from 'react';
import { CURRENCY_BY_COUNTRY, type Country, type Currency } from '@fena-test-task/shared';
import { guestRegionStore } from './guest-region';
import { useSessionUser } from './use-session-user';

export interface Shopper {
  /** `loading` until the session is known, so a page never fetches prices for the wrong person. */
  status: 'loading' | 'ready';
  /** Visitors and admins shop as guests. */
  kind: 'customer' | 'guest';
  country: Country;
  currency: Currency;
  canChooseRegion: boolean;
  chooseRegion: (country: Country) => void;
}

/**
 * The logged in customer's own, otherwise the guest's pick (GB by default), remembered across
 * reloads.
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
