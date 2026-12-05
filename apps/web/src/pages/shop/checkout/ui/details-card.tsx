import { UserRoundCheckIcon } from 'lucide-react';
import { NavLink } from 'react-router';
import type { Country, CustomerLookupResponse, Currency } from '@fena-test-task/shared';
import { COUNTRY_LABELS, CURRENCY_LABELS, routePaths } from '@/shared/config';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { EmailStep } from './email-step';

/** The account a guest looked up by email. */
export type Identity = CustomerLookupResponse & { email: string };

interface DetailsCardProps {
  /** `loading` until the session is known. */
  status: 'loading' | 'ready';
  isCustomer: boolean;
  /** The country and currency the shopper sees prices in. */
  country: Country;
  currency: Currency;
  /** The logged in customer's name, `null` for a guest. */
  customerName: string | null;
  /** The account the guest looked up, `null` before that. */
  identity: Identity | null;
  /** An email to fill in for a guest, such as the one of a reordered order. */
  initialEmail?: string | undefined;
  onFound: (identity: Identity) => void;
  /** The guest wants to enter a different email. */
  onReset: () => void;
}

/** "Your details": who is ordering. A customer is shown, a guest enters the email of an account. */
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
          <Skeleton className="h-10 w-full" aria-label="Loading your details" />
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
