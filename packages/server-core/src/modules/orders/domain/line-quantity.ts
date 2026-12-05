import type { OrderItemInput } from '@fena-test-task/shared';

interface LineQuantityIssue {
  path: string;
  message: string;
}

export function firstLineQuantityIssue(
  items: readonly OrderItemInput[],
  max: number,
): LineQuantityIssue | null {
  const index = items.findIndex((item) => item.quantity > max);
  if (index === -1) return null;
  return {
    path: `items.${index}.quantity`,
    message: `You can order at most ${max} of one product.`,
  };
}
