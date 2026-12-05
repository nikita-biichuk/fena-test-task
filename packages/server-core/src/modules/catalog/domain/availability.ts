import type { StockStatus, UnavailableReason } from '@fena-test-task/shared';

const LOW_STOCK_THRESHOLD = 5;

interface StockFacts {
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
}

export function stockStatusOf(product: StockFacts): StockStatus {
  if (product.inStock <= 0)
    return product.allowSellingWhenOutOfStock ? 'backorder' : 'out_of_stock';
  return product.inStock <= LOW_STOCK_THRESHOLD ? 'low_stock' : 'in_stock';
}

export function hasStockFor(product: StockFacts, quantity: number): boolean {
  return product.allowSellingWhenOutOfStock || product.inStock >= quantity;
}

/** A missing price comes first. */
export function unavailableReasonOf(
  product: StockFacts,
  unitPriceMinor: number | null,
): UnavailableReason | null {
  if (unitPriceMinor === null) return 'no_price';
  return hasStockFor(product, 1) ? null : 'out_of_stock';
}
