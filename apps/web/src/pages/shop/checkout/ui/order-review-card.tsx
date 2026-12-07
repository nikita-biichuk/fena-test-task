import { TriangleAlertIcon } from 'lucide-react';
import { NavLink } from 'react-router';
import type { UseQueryResult } from '@tanstack/react-query';
import { PriceBreakdown, PriceBreakdownSkeleton, PriceLines, type Quote } from '@/entities/order';
import { SuspendedSupportLink, usePayWindowMinutes } from '@/entities/support';
import { routePaths } from '@/shared/config';
import { pluralize } from '@/shared/lib/format';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { Spinner } from '@/shared/ui/spinner';
import { checkoutErrorMessage } from '../model/messages';
import { CheckoutErrorAlert } from './checkout-error-alert';

interface OrderReviewCardProps {
  ready: boolean;
  /** The email step is still the shopper's next move, so Continue is the one primary. */
  emailStep: boolean;
  quote: UseQueryResult<Quote>;
  stuck: boolean;
  priceChanged: boolean;
  placeError: Error | null;
  placing: boolean;
  onPlace: () => void;
}

export function OrderReviewCard({
  ready,
  emailStep,
  quote,
  stuck,
  priceChanged,
  placeError,
  placing,
  onPlace,
}: OrderReviewCardProps) {
  const payWindow = usePayWindowMinutes();
  return (
    <Card className="lg:sticky lg:top-6">
      <CardHeader>
        <CardTitle className="text-lg">
          <h2>Review your order</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {!ready ? (
          <p className="text-sm text-muted-foreground">
            Your prices appear here once we know your account.
          </p>
        ) : null}

        {priceChanged ? (
          <Alert>
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>The price changed</AlertTitle>
            <AlertDescription>
              Prices or your cart changed since you last looked. Check the new total below, then
              place your order again.
            </AlertDescription>
          </Alert>
        ) : null}

        {stuck ? (
          <div className="flex flex-col gap-2">
            <LoadErrorAlert
              compact
              text={
                <>
                  {checkoutErrorMessage(quote.error)} <SuspendedSupportLink error={quote.error} />
                </>
              }
              error={quote.error}
              onRetry={quote.refetch}
            />
            <NavLink to={routePaths.cart} className="w-fit text-sm underline underline-offset-4">
              Back to your cart
            </NavLink>
          </div>
        ) : null}

        {ready && quote.isPending && !stuck ? <PriceBreakdownSkeleton /> : null}

        {quote.data && !stuck ? (
          <>
            <PriceLines lines={quote.data.lines} currency={quote.data.currency} />
            <PriceBreakdown
              totals={quote.data}
              currency={quote.data.currency}
              vatRatePercent={quote.data.vatRatePercent}
              coupon={quote.data.coupon}
            />
          </>
        ) : null}

        {placeError ? <CheckoutErrorAlert error={placeError} /> : null}

        <Button
          type="button"
          variant={emailStep ? 'outline' : 'default'}
          size="lg"
          className="w-full"
          disabled={!quote.data || stuck || quote.isFetching || placing}
          onClick={onPlace}
        >
          {placing ? (
            <>
              <Spinner />
              Placing your order
            </>
          ) : (
            'Place order'
          )}
        </Button>
        <p className="text-xs text-muted-foreground">
          {payWindow === undefined
            ? 'You have a limited time to pay after placing the order.'
            : `You have ${pluralize(payWindow, 'minute')} to pay after placing the order.`}{' '}
          Stock is held for you until then.
        </p>
      </CardContent>
    </Card>
  );
}
