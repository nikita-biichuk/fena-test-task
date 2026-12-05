import { ShoppingCartIcon } from 'lucide-react';
import { formatMoney, type Currency } from '@fena-test-task/shared';
import { ProductIcon, StockBadge, type ProductListItem } from '@/entities/product';
import { Button } from '@/shared/ui/button';

interface ProductCardProps {
  product: ProductListItem;
  currency: Currency;
  vatRatePercent: number;
  inCart: number;
  limit: number;
  onAdd: () => void;
}

const NO_PRICE_LABEL = 'Not sold in this currency';

export function ProductCard({
  product,
  currency,
  vatRatePercent,
  inCart,
  limit,
  onAdd,
}: ProductCardProps) {
  const atLimit = inCart >= limit;
  const actionLabel = product.available
    ? atLimit
      ? 'Maximum in cart'
      : 'Add to cart'
    : 'Unavailable';
  const labelId = `product-${product.id}`;
  return (
    <article
      aria-labelledby={labelId}
      className="flex flex-col gap-4 rounded-xl bg-card p-4 text-card-foreground ring-1 ring-foreground/10"
    >
      <div className="flex items-start gap-3">
        <ProductIcon icon={product.icon} category={product.category} />
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 id={labelId} className="text-base leading-snug font-semibold">
            {product.name}
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {product.unavailableReason === 'no_price' ? (
              <span className="text-xs font-medium text-muted-foreground">{NO_PRICE_LABEL}</span>
            ) : (
              <StockBadge product={product} />
            )}
          </div>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{product.shortDescription}</p>
      <div className="mt-auto flex items-end justify-between gap-3">
        <div className="flex flex-col">
          {product.unitPriceMinor === null ? (
            <span className="text-sm text-muted-foreground">No price in {currency}</span>
          ) : (
            <>
              <span className="text-xl font-semibold tabular-nums">
                {formatMoney(product.unitPriceMinor, currency)}
              </span>
              <span className="text-xs text-muted-foreground">incl. {vatRatePercent}% VAT</span>
            </>
          )}
        </div>
        <div className="flex flex-col items-end gap-1">
          <Button
            type="button"
            size="lg"
            className="h-10 min-w-32 px-4"
            disabled={!product.available || atLimit}
            aria-label={`${actionLabel}: ${product.name}`}
            onClick={onAdd}
          >
            <ShoppingCartIcon aria-hidden="true" />
            {actionLabel}
          </Button>
          {inCart > 0 ? (
            <span className="text-xs text-muted-foreground">{inCart} in cart</span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
