import type { ProductListItem } from '../model/types';

/**
 * The per line limit, and also the units in stock unless the product may be sold out of stock. The
 * server checks again at checkout.
 */
export function maxAddable(product: ProductListItem, maxQuantityPerLine: number): number {
  if (product.allowSellingWhenOutOfStock) return maxQuantityPerLine;
  return Math.max(1, Math.min(maxQuantityPerLine, product.inStock));
}
