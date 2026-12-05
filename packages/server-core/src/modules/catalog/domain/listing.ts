import {
  addVat,
  priceIn,
  type Currency,
  type Product,
  type ProductListItem,
} from '@fena-test-task/shared';
import { stockStatusOf, unavailableReasonOf } from './availability';

/** The unit price includes VAT, rounded half up to the minor unit. */
export function toListItem(
  product: Product,
  currency: Currency,
  vatRatePercent: number,
): ProductListItem {
  const net = priceIn(product.priceList, currency);
  const unavailableReason = unavailableReasonOf(product, net);
  return {
    id: product.id,
    name: product.name,
    shortDescription: product.shortDescription,
    category: product.category,
    icon: product.icon,
    stockStatus: stockStatusOf(product),
    inStock: Math.max(0, product.inStock),
    allowSellingWhenOutOfStock: product.allowSellingWhenOutOfStock,
    unitPriceMinor: net === null ? null : addVat(net, vatRatePercent),
    available: unavailableReason === null,
    unavailableReason,
  };
}
