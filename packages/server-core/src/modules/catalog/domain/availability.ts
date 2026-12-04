import type { StockStatus, UnavailableReason } from '@fena-test-task/shared';

/** At or below this many units a product reads as "low stock". */
export const LOW_STOCK_THRESHOLD = 5;

/** The stock facts of a product. */
export interface StockFacts {
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
}

/** How a product's stock reads on the shop. */
export function stockStatusOf(product: StockFacts): StockStatus {
  if (product.inStock <= 0)
    return product.allowSellingWhenOutOfStock ? 'backorder' : 'out_of_stock';
  return product.inStock <= LOW_STOCK_THRESHOLD ? 'low_stock' : 'in_stock';
}

/** True when `quantity` units can be reserved: enough stock, or selling out of stock is allowed. */
export function hasStockFor(product: StockFacts, quantity: number): boolean {
  return product.allowSellingWhenOutOfStock || product.inStock >= quantity;
}

/** Why a product cannot be added to the cart, or `null` when it can. A missing price comes first. */
export function unavailableReasonOf(
  product: StockFacts,
  unitPriceMinor: number | null,
): UnavailableReason | null {
  if (unitPriceMinor === null) return 'no_price';
  return hasStockFor(product, 1) ? null : 'out_of_stock';
}
