import type { CartLine } from '../model/cart-store';

export function clampQuantity(quantity: number, max: number): number {
  if (!Number.isFinite(quantity)) return 1;
  return Math.min(Math.max(Math.trunc(quantity), 1), Math.max(max, 1));
}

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

export function removeLine(lines: readonly CartLine[], productId: string): CartLine[] {
  return lines.filter((line) => line.productId !== productId);
}

export function countUnits(lines: readonly CartLine[]): number {
  return lines.reduce((total, line) => total + line.quantity, 0);
}
