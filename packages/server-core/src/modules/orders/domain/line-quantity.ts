import type { OrderItemInput } from '@fena-test-task/shared';

/** A cart line that breaks a rule, with the field path the client can show it on. */
export interface LineQuantityIssue {
  path: string;
  message: string;
}

/** The first cart line that asks for more than `max` of one product, or `null` when none does. */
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
