import { useState } from 'react';
import { RefreshCwIcon, TriangleAlertIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useCart } from '@/entities/cart';
import { maxAddable, productQueries } from '@/entities/product';
import { useShopper } from '@/entities/session';
import { COUNTRY_LABELS } from '@/shared/config';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';
import { ProductCard } from './product-card';

/** `/`: every product with its price including VAT, in the shopper's currency, and a cart button. */
export function ProductsPage() {
  const shopper = useShopper();
  const cart = useCart();
  const products = useQuery({
    ...productQueries.list(shopper.country),
    enabled: shopper.status === 'ready',
  });
  // Said out loud to screen readers when something is added.
  const [announcement, setAnnouncement] = useState('');

  const data = products.data;
  const loading = shopper.status === 'loading' || products.isPending;

  return (
    <div className="flex flex-col gap-8">
      <title>Products · Fena Test Task</title>
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Furniture and electronics, delivered to the UK and Ireland
        </h1>
        <p className="max-w-prose text-muted-foreground">
          {data
            ? `Prices are in ${data.currency} and include ${data.vatRatePercent}% VAT for ${COUNTRY_LABELS[data.country]}.`
            : 'Prices include VAT for your country.'}
        </p>
      </header>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {products.isError ? (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            We could not load the products.
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void products.refetch()}
            >
              <RefreshCwIcon aria-hidden="true" />
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {loading && !products.isError ? (
        <div
          aria-busy="true"
          aria-label="Loading products"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[0, 1, 2, 3, 4, 5].map((slot) => (
            <Skeleton key={slot} className="h-52 rounded-xl" />
          ))}
        </div>
      ) : null}

      {data && data.products.length === 0 ? (
        <p className="rounded-xl bg-muted p-6 text-muted-foreground">
          There are no products on sale right now. Check back soon.
        </p>
      ) : null}

      {data ? (
        <section aria-label="Products" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.products.map((product) => {
            const limit = maxAddable(product, data.maxQuantityPerLine);
            return (
              <ProductCard
                key={product.id}
                product={product}
                currency={data.currency}
                vatRatePercent={data.vatRatePercent}
                inCart={cart.lines.find((line) => line.productId === product.id)?.quantity ?? 0}
                limit={limit}
                onAdd={() => {
                  cart.add(product.id, limit);
                  setAnnouncement(`Added ${product.name} to your cart.`);
                }}
              />
            );
          })}
        </section>
      ) : null}
    </div>
  );
}
