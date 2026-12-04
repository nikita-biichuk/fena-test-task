import { useState } from 'react';
import { InfoIcon, Loader2Icon, TriangleAlertIcon, UserRoundCheckIcon } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { NavLink, useNavigate } from 'react-router';
import type { CustomerLookupResponse } from '@fena-test-task/shared';
import { useCart } from '@/entities/cart';
import {
  COUPON_ERROR_CODES,
  orderQueries,
  PriceBreakdown,
  PriceLines,
  quoteSchema,
  type CouponErrorCode,
  type QuoteRequest,
} from '@/entities/order';
import { useSessionUser, useShopper } from '@/entities/session';
import { ApiError, isApiError } from '@/shared/api';
import { COUNTRY_LABELS, CURRENCY_LABELS, orderPath, routePaths } from '@/shared/config';
import { Alert, AlertDescription, AlertTitle } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { useApplyCoupon } from '../api/apply-coupon-mutation';
import { usePlaceOrder } from '../api/place-order-mutation';
import { checkoutErrorMessage } from '../model/messages';
import { CouponForm } from './coupon-form';
import { EmailStep } from './email-step';

type Identity = CustomerLookupResponse & { email: string };

const isCouponError = (error: unknown): boolean =>
  isApiError(error) &&
  (COUPON_ERROR_CODES as readonly string[]).includes(error.code as CouponErrorCode);

/**
 * `/checkout`: a guest enters the email of their account first, a logged in customer skips that.
 * Then an optional coupon, a live price breakdown from the server, and the order. The order is
 * only placed with the fingerprint of the quote the customer is looking at, so a price that moved
 * is shown again and never silently accepted.
 */
export function CheckoutPage() {
  const shopper = useShopper();
  const session = useSessionUser();
  const cart = useCart();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const place = usePlaceOrder();
  const applyCoupon = useApplyCoupon();

  const [identity, setIdentity] = useState<Identity | null>(null);
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [changedNotice, setChangedNotice] = useState(false);

  const isCustomer = shopper.kind === 'customer';
  const ready = shopper.status === 'ready' && (isCustomer || identity !== null);
  const baseRequest = {
    items: [...cart.lines],
    ...(isCustomer || !identity ? {} : { email: identity.email }),
  };
  const request: QuoteRequest = { ...baseRequest, ...(couponCode ? { couponCode } : {}) };
  const quote = useQuery({
    ...orderQueries.quote(request),
    enabled: ready && cart.lines.length > 0,
  });

  // A coupon that stops working after it was applied (used up meanwhile) is dropped, with the reason.
  if (couponCode && isCouponError(quote.error)) {
    setCouponError(quote.error instanceof ApiError ? quote.error.message : null);
    setCouponCode(null);
  }

  if (cart.lines.length === 0 && !place.isSuccess) {
    return (
      <div className="flex flex-col items-start gap-4 py-8">
        <title>Checkout · Fena shop</title>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Checkout</h1>
        <p className="text-muted-foreground">
          Your cart is empty, so there is nothing to check out.
        </p>
        <Button asChild>
          <NavLink to={routePaths.storefront}>Browse products</NavLink>
        </Button>
      </div>
    );
  }

  const countryChanged =
    identity !== null && !isCustomer && identity.deliveryCountry !== shopper.country;
  const currencyChanged =
    identity !== null && !isCustomer && identity.orderCurrency !== shopper.currency;
  const regionChanged = countryChanged || currencyChanged;
  const customerName = session.user?.kind === 'customer' ? session.user.name : null;

  function tryCoupon(code: string) {
    setCouponError(null);
    applyCoupon.mutate(
      { ...baseRequest, couponCode: code },
      {
        onSuccess: () => setCouponCode(code.trim()),
        onError: (error) => setCouponError(checkoutErrorMessage(error)),
      },
    );
  }

  function placeOrder() {
    if (!quote.data) return;
    setChangedNotice(false);
    place.mutate(
      { ...request, fingerprint: quote.data.fingerprint },
      {
        onSuccess: ({ order, accessToken }) => {
          cart.clear();
          void navigate(orderPath(order.id, isCustomer ? undefined : accessToken));
        },
        onError: (error) => {
          // The server sends the fresh quote with a 409: show it, so the customer can confirm it.
          const fresh = isApiError(error, 'QUOTE_CHANGED')
            ? quoteSchema.safeParse(error.body.quote)
            : null;
          if (fresh?.success) {
            queryClient.setQueryData(orderQueries.quote(request).queryKey, fresh.data);
            setChangedNotice(true);
            place.reset();
          } else if (couponCode && isCouponError(error)) {
            // The coupon stopped working: drop it, so the quote below shows the price without it.
            setCouponError(checkoutErrorMessage(error));
            setCouponCode(null);
            place.reset();
          }
        },
      },
    );
  }

  const placeError =
    place.isError && !isApiError(place.error, 'QUOTE_CHANGED')
      ? checkoutErrorMessage(place.error)
      : null;
  const stuck = quote.isError && !isCouponError(quote.error);

  return (
    <div className="flex flex-col gap-6">
      <title>Checkout · Fena shop</title>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Checkout</h1>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                <h2>Your details</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {shopper.status === 'loading' ? (
                <Skeleton className="h-10 w-full" aria-label="Loading your details" />
              ) : isCustomer ? (
                <p className="flex items-center gap-2 text-sm">
                  <UserRoundCheckIcon className="size-4 shrink-0" aria-hidden="true" />
                  <span>
                    Ordering as <strong>{customerName}</strong>. Prices are in {shopper.currency}{' '}
                    for {COUNTRY_LABELS[shopper.country]}.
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
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setIdentity(null);
                      setCouponCode(null);
                      setCouponError(null);
                    }}
                  >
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
                  <EmailStep onFound={setIdentity} />
                </div>
              )}
            </CardContent>
          </Card>

          {regionChanged && identity ? (
            <Alert>
              <InfoIcon aria-hidden="true" />
              <AlertTitle>These prices are for your account</AlertTitle>
              <AlertDescription>
                You were browsing prices in {shopper.currency} for {COUNTRY_LABELS[shopper.country]}
                . Your account pays in {identity.orderCurrency} and is delivered to{' '}
                {COUNTRY_LABELS[identity.deliveryCountry]}, so the prices below are worked out again
                for you and can differ.
              </AlertDescription>
            </Alert>
          ) : null}

          {ready ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  <h2>Coupon</h2>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CouponForm
                  applied={couponCode ? (quote.data?.coupon?.code ?? couponCode) : null}
                  pending={applyCoupon.isPending}
                  error={couponError}
                  onApply={tryCoupon}
                  onRemove={() => {
                    setCouponCode(null);
                    setCouponError(null);
                  }}
                />
              </CardContent>
            </Card>
          ) : null}
        </div>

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

            {changedNotice ? (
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
              <Alert variant="destructive">
                <TriangleAlertIcon aria-hidden="true" />
                <AlertDescription className="flex flex-col gap-2">
                  {checkoutErrorMessage(quote.error)}
                  <NavLink to={routePaths.cart} className="w-fit underline underline-offset-4">
                    Back to your cart
                  </NavLink>
                </AlertDescription>
              </Alert>
            ) : null}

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

            {placeError ? (
              <Alert variant="destructive">
                <TriangleAlertIcon aria-hidden="true" />
                <AlertDescription className="flex flex-col gap-2">
                  {placeError}
                  <NavLink to={routePaths.cart} className="w-fit underline underline-offset-4">
                    Back to your cart
                  </NavLink>
                </AlertDescription>
              </Alert>
            ) : null}

            <Button
              type="button"
              size="lg"
              className="h-11 w-full text-base"
              disabled={!quote.data || stuck || quote.isFetching || place.isPending}
              onClick={placeOrder}
            >
              {place.isPending ? (
                <>
                  <Loader2Icon className="animate-spin" aria-hidden="true" />
                  Placing your order
                </>
              ) : (
                'Place order'
              )}
            </Button>
            <p className="text-xs text-muted-foreground">
              You have a few minutes to pay after placing the order. Stock is held for you until
              then.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
