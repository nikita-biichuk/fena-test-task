import { Trash2Icon } from 'lucide-react';
import { formatMoney, type Currency } from '@fena-test-task/shared';
import { ProductIcon, StockBadge, type ProductListItem } from '@/entities/product';
import { Button } from '@/shared/ui/button';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog';
import { QuantityStepper } from './quantity-stepper';

interface CartLineRowProps {
  /** `undefined` when the product is no longer in the shop list. */
  product: ProductListItem | undefined;
  quantity: number;
  currency: Currency;
  limit: number;
  lineTotalMinor: number | undefined;
  onQuantityChange: (quantity: number) => void;
  onRemove: () => void;
}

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
        <ProductIcon
          icon={product?.icon ?? null}
          category={product?.category ?? null}
          className="size-10"
        />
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
        <ConfirmDialog
          trigger={
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              className="size-10"
              aria-label={`Remove ${name} from the cart`}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>
          }
          title={`Remove ${name} from the cart?`}
          description="It leaves your cart. You can add it again from the shop."
          cancelLabel="Keep it"
          confirmLabel="Remove"
          closesOnConfirm
          onConfirm={onRemove}
        />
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
