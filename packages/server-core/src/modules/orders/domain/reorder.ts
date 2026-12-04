import {
  priceIn,
  type Currency,
  type OrderItemInput,
  type ProductCategory,
  type ReorderChange,
} from '@fena-test-task/shared';

/** A line of the expired order. */
export interface ReorderLine {
  productId: string;
  productName: string;
  quantity: number;
}

/** The facts of a product the reorder needs, as it is now. */
export interface ReorderProduct {
  id: string;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  category: ProductCategory | null;
  priceList: { gbpMinor?: number | undefined; eurMinor?: number | undefined };
}

/** The cart a reorder fills, with what it had to change. */
export interface ReorderPlan {
  items: OrderItemInput[];
  /** The category of each kept line, for checking the coupon again. */
  categories: (ProductCategory | null)[];
  changes: ReorderChange[];
}

/**
 * Works out the cart for a reorder of an expired order: the same items as they can be bought
 * today in the customer's currency. A product that is gone, has no price in the currency or is
 * out of stock is left out. A quantity the stock or the per line limit no longer allows is cut to
 * what is allowed. Nothing is priced here: checkout quotes the cart fresh.
 */
export function planReorder(input: {
  lines: readonly ReorderLine[];
  products: ReadonlyMap<string, ReorderProduct>;
  currency: Currency;
  maxQuantityPerLine: number;
}): ReorderPlan {
  const plan: ReorderPlan = { items: [], categories: [], changes: [] };
  for (const line of input.lines) {
    const product = input.products.get(line.productId);
    const removed = (reason: 'not_sold' | 'no_price' | 'out_of_stock') =>
      plan.changes.push({
        kind: 'removed',
        productId: line.productId,
        name: line.productName,
        reason,
      });
    if (!product) {
      removed('not_sold');
      continue;
    }
    if (priceIn(product.priceList, input.currency) === null) {
      removed('no_price');
      continue;
    }
    const sellable = product.allowSellingWhenOutOfStock
      ? input.maxQuantityPerLine
      : Math.min(input.maxQuantityPerLine, product.inStock);
    if (sellable < 1) {
      removed('out_of_stock');
      continue;
    }
    const quantity = Math.min(line.quantity, sellable);
    if (quantity < line.quantity) {
      plan.changes.push({
        kind: 'reduced',
        productId: line.productId,
        name: line.productName,
        from: line.quantity,
        to: quantity,
      });
    }
    plan.items.push({ productId: line.productId, quantity });
    plan.categories.push(product.category);
  }
  return plan;
}
