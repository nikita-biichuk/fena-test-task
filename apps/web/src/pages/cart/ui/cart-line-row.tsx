import { Trash2Icon } from 'lucide-react';
import { formatMoney, type Currency } from '@fena-test-task/shared';
import { CategoryIcon, StockBadge, type ProductListItem } from '@/entities/product';
import { Button } from '@/shared/ui/button';
import { QuantityStepper } from './quantity-stepper';

interface CartLineRowProps {
  /** `undefined` when the product is no longer in the shop list. */
  product: ProductListItem | undefined;
  quantity: number;
  currency: Currency;
  /** The most of this product the cart can hold. */
  limit: number;
  /** The line total the server worked out, once the quote has arrived. */
  lineTotalMinor: number | undefined;
  onQuantityChange: (quantity: number) => void;
  onRemove: () => void;
}

/** One cart line: the product, its VAT inclusive unit price, the quantity control and the line total. */
export function CartLineRow({
  product,
  quantity,
  currency,
  limit,
  lineTotalMinor,
  onQuantityChange,
  onRemove,
}: CartLineRowProps) {
  const name = product?.name ?? 'This product';
  const unavailable = !product || !product.available;
  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex items-start gap-3">
        <CategoryIcon category={product?.category ?? null} className="size-10" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-medium">{product ? product.name : 'Product no longer sold'}</span>
          {product && !unavailable && product.unitPriceMinor !== null ? (
            <span className="text-sm text-muted-foreground">
              {formatMoney(product.unitPriceMinor, currency)} each, incl. VAT
            </span>
          ) : (
            <span className="text-sm text-destructive">
              {product?.unavailableReason === 'no_price'
                ? `Not sold in ${currency}. Remove it to continue.`
                : product
                  ? 'Out of stock. Remove it to continue.'
                  : 'It cannot be bought any more. Remove it to continue.'}
            </span>
          )}
          {product && !unavailable ? (
            <div>
              <StockBadge product={product} />
            </div>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className="size-10"
          aria-label={`Remove ${name} from the cart`}
          onClick={onRemove}
        >
          <Trash2Icon aria-hidden="true" />
        </Button>
      </div>
      {unavailable ? null : (
        <div className="flex items-center justify-between gap-3">
          <QuantityStepper
            subject={name}
            value={quantity}
            max={limit}
            onChange={onQuantityChange}
          />
          <span className="text-base font-semibold tabular-nums" aria-label="Line total">
            {lineTotalMinor === undefined ? '…' : formatMoney(lineTotalMinor, currency)}
          </span>
        </div>
      )}
    </li>
  );
}
