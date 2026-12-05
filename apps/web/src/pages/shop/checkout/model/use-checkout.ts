import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { useCart } from '@/entities/cart';
import { orderQueries, quoteSchema, readReorderHandoff, type QuoteRequest } from '@/entities/order';
import { useSessionUser, useShopper } from '@/entities/session';
import { isApiError } from '@/shared/api';
import { orderPath } from '@/shared/config';
import { useApplyCoupon } from '../api/apply-coupon-mutation';
import { usePlaceOrder } from '../api/place-order-mutation';
import { isCouponError } from './coupon-error';
import type { Identity } from './identity';
import { checkoutErrorMessage } from './messages';
import { useCouponState } from './use-coupon-state';

/**
 * Everything the checkout page shows and does: who is ordering, the coupon, the live quote from
 * the server and placing the order. The order is only placed with the fingerprint of the quote the
 * customer is looking at, so a price that moved is shown again and never silently accepted.
 */
export function useCheckout() {
  const shopper = useShopper();
  const session = useSessionUser();
  const cart = useCart();
  const location = useLocation();
  // Set when the customer came here from "Reorder" on an expired order.
  const [reorder] = useState(() => readReorderHandoff(location.state));
  const [identity, setIdentity] = useState<Identity | null>(null);
  // A reordered coupon was checked by the server a moment ago; the quote checks it again.
  const coupon = useCouponState(reorder?.couponCode ?? null);

  const isCustomer = shopper.kind === 'customer';
  const ready = shopper.status === 'ready' && (isCustomer || identity !== null);
  const baseRequest = {
    items: [...cart.lines],
    ...(isCustomer || !identity ? {} : { email: identity.email }),
  };
  const request: QuoteRequest = {
    ...baseRequest,
    ...(coupon.code ? { couponCode: coupon.code } : {}),
  };
  const quote = useQuery({
    ...orderQueries.quote(request),
    enabled: ready && cart.lines.length > 0,
  });
  useDropCouponOnQuoteError(quote.error, coupon);

  const place = usePlaceOrderAction({
    request,
    quoteFingerprint: quote.data?.fingerprint,
    coupon,
    isCustomer,
  });
  const applyCoupon = useApplyCoupon();

  return {
    shopper,
    cart,
    reorder,
    identity,
    isCustomer,
    ready,
    quote,
    coupon,
    place,
    customerName: session.user?.kind === 'customer' ? session.user.name : null,
    regionChanged:
      identity !== null &&
      !isCustomer &&
      (identity.deliveryCountry !== shopper.country || identity.orderCurrency !== shopper.currency),
    stuck: quote.isError && !isCouponError(quote.error),
    couponPending: applyCoupon.isPending,
    setIdentity,
    resetIdentity: () => {
      setIdentity(null);
      coupon.drop();
    },
    tryCoupon: (code: string) => {
      coupon.clearError();
      applyCoupon.mutate(
        { ...baseRequest, couponCode: code },
        {
          onSuccess: () => coupon.apply(code.trim()),
          onError: (error) => coupon.refuse(checkoutErrorMessage(error)),
        },
      );
    },
  };
}

type CouponState = ReturnType<typeof useCouponState>;

/**
 * A coupon that stops working after it was applied (used up meanwhile) is dropped, with the
 * reason. Each new quote error is looked at once (React's "adjust state when a value changes"
 * pattern), so a persisting error can never set state again and loop.
 */
function useDropCouponOnQuoteError(quoteError: unknown, coupon: CouponState): void {
  const [seenQuoteError, setSeenQuoteError] = useState<unknown>(null);
  if (quoteError === seenQuoteError) return;
  setSeenQuoteError(quoteError);
  if (coupon.code && isCouponError(quoteError)) coupon.drop(checkoutErrorMessage(quoteError));
}

interface PlaceOrderActionInput {
  request: QuoteRequest;
  quoteFingerprint: string | undefined;
  coupon: CouponState;
  isCustomer: boolean;
}

/** Places the order for the quote on screen, and says what to do when the server refuses. */
function usePlaceOrderAction({
  request,
  quoteFingerprint,
  coupon,
  isCustomer,
}: PlaceOrderActionInput) {
  const cart = useCart();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const place = usePlaceOrder();
  const [changedNotice, setChangedNotice] = useState(false);

  function placeOrder() {
    if (!quoteFingerprint) return;
    setChangedNotice(false);
    place.mutate(
      { ...request, fingerprint: quoteFingerprint },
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
          } else if (coupon.code && isCouponError(error)) {
            // The coupon stopped working: drop it, so the quote below shows the price without it.
            coupon.drop(checkoutErrorMessage(error));
            place.reset();
          }
        },
      },
    );
  }

  return {
    placeOrder,
    isSuccess: place.isSuccess,
    isPending: place.isPending,
    changedNotice,
    error:
      place.isError && !isApiError(place.error, 'QUOTE_CHANGED')
        ? checkoutErrorMessage(place.error)
        : null,
  };
}
