import { UserRoundCheckIcon } from 'lucide-react';
import { NavLink } from 'react-router';
import type { Country, Currency } from '@fena-test-task/shared';
import { COUNTRY_LABELS, CURRENCY_LABELS, routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { LoadingRegion } from '@/shared/ui/skeleton-shapes';
import type { Identity } from '../model/identity';
import { EmailStep } from './email-step';

interface DetailsCardProps {
  status: 'loading' | 'ready';
  isCustomer: boolean;
  country: Country;
  currency: Currency;
  customerName: string | null;
  identity: Identity | null;
  initialEmail?: string | undefined;
  onFound: (identity: Identity) => void;
  onReset: () => void;
}

export function DetailsCard({
  status,
  isCustomer,
  country,
  currency,
  customerName,
  identity,
  initialEmail,
  onFound,
  onReset,
}: DetailsCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          <h2>Your details</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {status === 'loading' ? (
          <LoadingRegion label="Loading your details">
            <Skeleton className="h-10 w-full" />
          </LoadingRegion>
        ) : isCustomer ? (
          <p className="flex items-center gap-2 text-sm">
            <UserRoundCheckIcon className="size-4 shrink-0" aria-hidden="true" />
            <span>
              Ordering as <strong>{customerName}</strong>. Prices are in {currency} for{' '}
              {COUNTRY_LABELS[country]}.
            </span>
          </p>
        ) : identity ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex min-w-0 items-center gap-2 text-sm">
              <UserRoundCheckIcon className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                Ordering for <strong className="break-all">{identity.email}</strong>.{' '}
                {CURRENCY_LABELS[identity.orderCurrency]}, delivered to{' '}
                {COUNTRY_LABELS[identity.deliveryCountry]}.
              </span>
            </p>
            <Button type="button" variant="outline" size="sm" onClick={onReset}>
              Use a different email
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              Enter the email of your account to see your price. Already have a login link?{' '}
              <NavLink
                to={`${routePaths.login}?next=${encodeURIComponent(routePaths.checkout)}`}
                className="underline underline-offset-4 hover:text-foreground"
              >
                Log in instead
              </NavLink>
              .
            </p>
            <EmailStep initialEmail={initialEmail} onFound={onFound} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
