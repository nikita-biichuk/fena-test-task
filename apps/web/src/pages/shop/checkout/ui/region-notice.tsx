import { InfoIcon } from 'lucide-react';
import type { Country, Currency } from '@fena-test-task/shared';
import { COUNTRY_LABELS } from '@/shared/config';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import type { Identity } from '../model/identity';

interface RegionNoticeProps {
  country: Country;
  currency: Currency;
  identity: Identity;
}

export function RegionNotice({ country, currency, identity }: RegionNoticeProps) {
  return (
    <Alert>
      <InfoIcon aria-hidden="true" />
      <AlertTitle>These prices are for your account</AlertTitle>
      <AlertDescription>
        You were browsing prices in {currency} for {COUNTRY_LABELS[country]}. Your account pays in{' '}
        {identity.orderCurrency} and is delivered to {COUNTRY_LABELS[identity.deliveryCountry]}, so
        the prices below are worked out again for you and can differ.
      </AlertDescription>
    </Alert>
  );
}
