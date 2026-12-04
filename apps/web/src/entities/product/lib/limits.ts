import type { ProductListItem } from '../model/types';

/**
 * The most of one product that can go into the cart: the per line limit, and also the units in
 * stock unless the product may be sold out of stock. The server checks again at checkout.
 */
export function maxAddable(product: ProductListItem, maxQuantityPerLine: number): number {
  if (product.stockStatus === 'backorder') return maxQuantityPerLine;
  return Math.max(1, Math.min(maxQuantityPerLine, product.inStock));
}
