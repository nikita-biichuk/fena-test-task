import { cartLinesSchema, type OrderItemInput } from '@fena-test-task/shared';
import { createLocalStore } from '@/shared/lib/local-store';

/** Prices are never kept in the browser. */
export type CartLine = OrderItemInput;

const EMPTY: CartLine[] = [];

/** It lives in the browser, so it works for guests and survives a reload. */
export const cartStore = createLocalStore<CartLine[]>(
  'fena-test-task.cart.v1',
  (raw) => {
    const parsed = cartLinesSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  },
  EMPTY,
);
