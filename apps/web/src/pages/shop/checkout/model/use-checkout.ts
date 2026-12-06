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

/** Checkout state; the order is placed with the fingerprint of the quote on screen. */
export function useCheckout() {
  const shopper = useShopper();
  const session = useSessionUser();
  const cart = useCart();
  const location = useLocation();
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
  const tryCoupon = useTryCoupon(baseRequest, coupon);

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
    regionChanged: !isCustomer && identity !== null && regionDiffers(identity, shopper),
    stuck: quote.isError && !isCouponError(quote.error),
    couponPending: tryCoupon.pending,
    setIdentity,
    resetIdentity: () => {
      setIdentity(null);
      coupon.drop();
    },
    tryCoupon: tryCoupon.apply,
  };
}

/** True when the account the guest named lives in another region than the prices on screen. */
function regionDiffers(identity: Identity, shopper: { country: string; currency: string }) {
  return (
    identity.deliveryCountry !== shopper.country || identity.orderCurrency !== shopper.currency
  );
}

type CouponState = ReturnType<typeof useCouponState>;

/** Asks the server to quote the cart with a coupon, and applies it only if the quote is good. */
function useTryCoupon(baseRequest: Omit<QuoteRequest, 'couponCode'>, coupon: CouponState) {
  const applyCoupon = useApplyCoupon();
  return {
    pending: applyCoupon.isPending,
    apply: (code: string) => {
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

// React's "adjust state when a value changes" pattern: each new
// quote error is read once, so a persisting one cannot loop.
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
    errorNeedsSupport: isApiError(place.error, 'ACCOUNT_SUSPENDED'),
  };
}
