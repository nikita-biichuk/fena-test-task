import { ArrowRightIcon, ShoppingCartIcon, TriangleAlertIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink } from 'react-router';
import type { QuoteRequest } from '@fena-test-task/shared';
import { useCart } from '@/entities/cart';
import { orderQueries, PriceBreakdown } from '@/entities/order';
import { maxAddable, productQueries } from '@/entities/product';
import { useShopper } from '@/entities/session';
import { COUNTRY_LABELS, routePaths } from '@/shared/config';
import { ApiError } from '@/shared/api';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';
import { CartLineRow } from './cart-line-row';

/** `/cart`: the browser cart with quantity controls, and a price summary worked out by the server. */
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

  const quoteError = quote.error instanceof ApiError ? quote.error.message : null;
  const canCheckout = !blocked && buyable.length > 0 && quoteError === null;

  return (
    <div className="flex flex-col gap-6">
      <title>Cart · Fena Test Task</title>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Your cart</h1>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <section aria-label="Items in your cart" className="min-w-0">
          {products.isError ? (
            <Alert variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertDescription>
                We could not load your products. Refresh the page to try again.
              </AlertDescription>
            </Alert>
          ) : null}
          {products.isPending && !products.isError ? (
            <div aria-busy="true" aria-label="Loading your cart" className="flex flex-col gap-3">
              <Skeleton className="h-24 rounded-xl" />
              <Skeleton className="h-24 rounded-xl" />
            </div>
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
            {quoteError ? (
              <Alert variant="destructive">
                <TriangleAlertIcon aria-hidden="true" />
                <AlertDescription>{quoteError}</AlertDescription>
              </Alert>
            ) : null}
            {quote.data ? (
              <PriceBreakdown
                totals={quote.data}
                currency={quote.data.currency}
                vatRatePercent={quote.data.vatRatePercent}
                coupon={null}
              />
            ) : quoteError ? null : (
              <div
                aria-busy="true"
                aria-label="Working out your prices"
                className="flex flex-col gap-2"
              >
                <Skeleton className="h-5 w-full" />
                <Skeleton className="h-5 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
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
              <Button asChild size="lg" className="h-11 w-full text-base">
                <NavLink to={routePaths.checkout}>
                  Go to checkout
                  <ArrowRightIcon aria-hidden="true" />
                </NavLink>
              </Button>
            ) : (
              <Button size="lg" className="h-11 w-full text-base" disabled>
                Go to checkout
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
