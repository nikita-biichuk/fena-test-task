import {
  priceIn,
  type Currency,
  type OrderItemInput,
  type ProductCategory,
  type ReorderChange,
} from '@fena-test-task/shared';

interface ReorderLine {
  productId: string;
  productName: string;
  quantity: number;
}

export interface ReorderProduct {
  id: string;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  category: ProductCategory | null;
  priceList: { gbpMinor?: number | undefined; eurMinor?: number | undefined };
}

interface ReorderPlan {
  items: OrderItemInput[];
  categories: (ProductCategory | null)[];
  changes: ReorderChange[];
}

/** Nothing is priced here: checkout quotes the cart fresh. */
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
