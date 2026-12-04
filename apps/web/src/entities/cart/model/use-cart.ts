import { useSyncExternalStore } from 'react';
import { addToLines, countUnits, removeLine, setLineQuantity } from '../lib/cart-lines';
import { cartStore, type CartLine } from './cart-store';

/** The cart and the ways to change it. `max` is always the most of one product allowed. */
export interface Cart {
  lines: readonly CartLine[];
  /** Units in total, for the header. */
  count: number;
  add: (productId: string, max: number) => void;
  setQuantity: (productId: string, quantity: number, max: number) => void;
  remove: (productId: string) => void;
  /** Replaces the whole cart, such as a reorder that refills it. */
  replace: (lines: readonly CartLine[]) => void;
  clear: () => void;
}

/** Reads the browser cart and changes it. Every component using it stays in step, across tabs too. */
export function useCart(): Cart {
  const lines = useSyncExternalStore(cartStore.subscribe, cartStore.get);
  return {
    lines,
    count: countUnits(lines),
    add: (productId, max) => cartStore.set(addToLines(cartStore.get(), productId, 1, max)),
    setQuantity: (productId, quantity, max) =>
      cartStore.set(setLineQuantity(cartStore.get(), productId, quantity, max)),
    remove: (productId) => cartStore.set(removeLine(cartStore.get(), productId)),
    replace: (next) => cartStore.set([...next]),
    clear: () => cartStore.set([]),
  };
}
