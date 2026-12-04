import type { CartLine } from '../model/cart-store';

/** Keeps a quantity between 1 and `max`, whole numbers only. */
export function clampQuantity(quantity: number, max: number): number {
  if (!Number.isFinite(quantity)) return 1;
  return Math.min(Math.max(Math.trunc(quantity), 1), Math.max(max, 1));
}

/** The cart with `quantity` more of a product, up to `max`. */
export function addToLines(
  lines: readonly CartLine[],
  productId: string,
  quantity: number,
  max: number,
): CartLine[] {
  const existing = lines.find((line) => line.productId === productId);
  if (!existing) return [...lines, { productId, quantity: clampQuantity(quantity, max) }];
  return lines.map((line) =>
    line.productId === productId
      ? { productId, quantity: clampQuantity(line.quantity + quantity, max) }
      : line,
  );
}

/** The cart with one product set to exactly `quantity`, kept between 1 and `max`. */
export function setLineQuantity(
  lines: readonly CartLine[],
  productId: string,
  quantity: number,
  max: number,
): CartLine[] {
  return lines.map((line) =>
    line.productId === productId ? { productId, quantity: clampQuantity(quantity, max) } : line,
  );
}

/** The cart without one product. */
export function removeLine(lines: readonly CartLine[], productId: string): CartLine[] {
  return lines.filter((line) => line.productId !== productId);
}

/** How many units are in the cart in total, which the header shows. */
export function countUnits(lines: readonly CartLine[]): number {
  return lines.reduce((total, line) => total + line.quantity, 0);
}
