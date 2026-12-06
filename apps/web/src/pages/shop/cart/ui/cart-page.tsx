import { ArrowRightIcon, ShoppingCartIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink } from 'react-router';
import { ACCOUNT_SUSPENDED_MESSAGE, type QuoteRequest } from '@fena-test-task/shared';
import { useCart } from '@/entities/cart';
import { orderQueries, PriceBreakdown, PriceBreakdownSkeleton } from '@/entities/order';
import { maxAddable, productQueries } from '@/entities/product';
import { useShopper } from '@/entities/session';
import { SupportLink } from '@/entities/support';
import { COUNTRY_LABELS, routePaths } from '@/shared/config';
import { isApiError, NETWORK_ERROR_MESSAGE } from '@/shared/api';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { LoadingRegion } from '@/shared/ui/skeleton-shapes';
import { CartLineRow } from './cart-line-row';
import { CartLineSkeleton } from './cart-line-skeleton';

/** A refusal from the server says what is wrong; any other failure is worth trying again. */
function quoteErrorText(error: unknown): string {
  if (isApiError(error, 'ACCOUNT_SUSPENDED')) return ACCOUNT_SUSPENDED_MESSAGE;
  if (isApiError(error, 'NETWORK_ERROR')) return NETWORK_ERROR_MESSAGE;
  if (isApiError(error) && error.status < 500) return error.message;
  return 'We could not work out your prices.';
}

/** `/cart` */
export function CartPage() {
  const shopper = useShopper();
  const cart = useCart();
  const products = useQuery({
    ...productQueries.list(shopper.country),
    enabled: shopper.status === 'ready' && cart.lines.length > 0,
  });
  const shop = products.data;

  // Only lines that can be bought are priced; the rest are flagged and need removing.
  const buyable = cart.lines.filter(
    (line) => shop?.products.find((product) => product.id === line.productId)?.available,
  );
  const request: QuoteRequest =
    shopper.kind === 'customer' ? { items: buyable } : { country: shopper.country, items: buyable };
  const quote = useQuery({
    ...orderQueries.quote(request),
    enabled: shopper.status === 'ready' && buyable.length > 0,
  });
  const blocked = buyable.length !== cart.lines.length;

  if (cart.lines.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <title>Cart · Fena Test Task</title>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Your cart</h1>
        <div className="flex flex-col items-start gap-4 rounded-xl bg-muted p-6 sm:p-8">
          <ShoppingCartIcon className="size-8 text-muted-foreground" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <p className="text-lg font-medium">Your cart is empty</p>
            <p className="text-muted-foreground">Add a product to see your price breakdown here.</p>
          </div>
          <Button asChild>
            <NavLink to={routePaths.storefront}>Browse products</NavLink>
          </Button>
        </div>
      </div>
    );
  }

  const canCheckout = !blocked && buyable.length > 0 && !quote.isError;

  return (
    <div className="flex flex-col gap-6">
      <title>Cart · Fena Test Task</title>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Your cart</h1>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <section aria-label="Items in your cart" className="min-w-0">
          {products.isError ? (
            <LoadErrorAlert
              text="We could not load your products."
              error={products.error}
              onRetry={products.refetch}
            />
          ) : null}
          {products.isPending && !products.isError ? (
            <LoadingRegion label="Loading your cart">
              <ul className="flex flex-col divide-y divide-border rounded-xl bg-card px-4 ring-1 ring-foreground/10">
                {cart.lines.map((line) => (
                  <CartLineSkeleton key={line.productId} />
                ))}
              </ul>
            </LoadingRegion>
          ) : null}
          {shop ? (
            <ul className="flex flex-col divide-y divide-border rounded-xl bg-card px-4 ring-1 ring-foreground/10">
              {cart.lines.map((line) => {
                const product = shop.products.find((candidate) => candidate.id === line.productId);
                const limit = product ? maxAddable(product, shop.maxQuantityPerLine) : 1;
                return (
                  <CartLineRow
                    key={line.productId}
                    product={product}
                    quantity={Math.min(line.quantity, limit)}
                    currency={shop.currency}
                    limit={limit}
                    lineTotalMinor={
                      quote.data?.lines.find((priced) => priced.productId === line.productId)
                        ?.totalMinor
                    }
                    onQuantityChange={(quantity) =>
                      cart.setQuantity(line.productId, quantity, limit)
                    }
                    onRemove={() => cart.remove(line.productId)}
                  />
                );
              })}
            </ul>
          ) : null}
        </section>

        <Card className="lg:sticky lg:top-6">
          <CardHeader>
            <CardTitle className="text-lg">Order summary</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {quote.isError ? (
              <LoadErrorAlert
                compact
                text={
                  <>
                    {quoteErrorText(quote.error)}{' '}
                    {isApiError(quote.error, 'ACCOUNT_SUSPENDED') ? <SupportLink /> : null}
                  </>
                }
                error={quote.error}
                onRetry={quote.refetch}
              />
            ) : null}
            {quote.data ? (
              <PriceBreakdown
                totals={quote.data}
                currency={quote.data.currency}
                vatRatePercent={quote.data.vatRatePercent}
                coupon={null}
              />
            ) : quote.isError ? null : (
              <PriceBreakdownSkeleton />
            )}
            {shopper.kind === 'guest' ? (
              <p className="text-sm text-muted-foreground">
                Priced for {COUNTRY_LABELS[shopper.country]}. At checkout you confirm your own
                prices, which depend on your account.
              </p>
            ) : null}
            {blocked ? (
              <p className="text-sm text-destructive">
                Remove the items that cannot be bought to continue.
              </p>
            ) : null}
            {canCheckout ? (
              <Button asChild size="lg" className="w-full">
                <NavLink to={routePaths.checkout}>
                  Go to checkout
                  <ArrowRightIcon aria-hidden="true" />
                </NavLink>
              </Button>
            ) : (
              <Button size="lg" className="w-full" disabled>
                Go to checkout
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
