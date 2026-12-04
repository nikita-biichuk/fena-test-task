import { ShoppingCartIcon } from 'lucide-react';
import { formatMoney, type Currency } from '@fena-test-task/shared';
import { CategoryIcon, StockBadge, type ProductListItem } from '@/entities/product';
import { Button } from '@/shared/ui/button';

interface ProductCardProps {
  product: ProductListItem;
  currency: Currency;
  vatRatePercent: number;
  /** Units of this product already in the cart. */
  inCart: number;
  /** The most of this product the cart can hold. */
  limit: number;
  onAdd: () => void;
}

const UNAVAILABLE_LABELS = {
  no_price: 'Not sold in this currency',
  out_of_stock: 'Out of stock',
} as const;

/** One product: category icon, name, short description, stock, the price with VAT and an add button. */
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
        <CategoryIcon category={product.category} />
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 id={labelId} className="text-base leading-snug font-semibold">
            {product.name}
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {product.unavailableReason === 'no_price' ? null : <StockBadge product={product} />}
            {product.unavailableReason === 'no_price' ? (
              <span className="text-xs font-medium text-muted-foreground">
                {UNAVAILABLE_LABELS.no_price}
              </span>
            ) : null}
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
