import { Loader2Icon, TriangleAlertIcon } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { PriceBreakdown, PriceLines, type Quote } from '@/entities/order';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { checkoutErrorMessage } from '../model/messages';
import { CheckoutErrorAlert } from './checkout-error-alert';

interface OrderReviewCardProps {
  /** False until the account is known: no prices can be worked out before that. */
  ready: boolean;
  quote: UseQueryResult<Quote>;
  /** The quote failed for a reason the customer cannot fix here. */
  stuck: boolean;
  /** The server refused the order because the price moved. */
  priceChanged: boolean;
  /** The message of a failed order, if any. */
  placeError: string | null;
  placing: boolean;
  onPlace: () => void;
}

/** "Review your order": the priced lines and totals, and the button that places the order. */
export function OrderReviewCard({
  ready,
  quote,
  stuck,
  priceChanged,
  placeError,
  placing,
  onPlace,
}: OrderReviewCardProps) {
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

        {stuck ? <CheckoutErrorAlert message={checkoutErrorMessage(quote.error)} /> : null}

        {ready && quote.isPending && !stuck ? (
          <div
            aria-busy="true"
            aria-label="Working out your prices"
            className="flex flex-col gap-2"
          >
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : null}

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

        {placeError ? <CheckoutErrorAlert message={placeError} /> : null}

        <Button
          type="button"
          size="lg"
          className="h-11 w-full text-base"
          disabled={!quote.data || stuck || quote.isFetching || placing}
          onClick={onPlace}
        >
          {placing ? (
            <>
              <Loader2Icon className="animate-spin" aria-hidden="true" />
              Placing your order
            </>
          ) : (
            'Place order'
          )}
        </Button>
        <p className="text-xs text-muted-foreground">
          You have a few minutes to pay after placing the order. Stock is held for you until then.
        </p>
      </CardContent>
    </Card>
  );
}
