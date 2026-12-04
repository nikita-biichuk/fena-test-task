import { reorderResponseSchema, type ReorderResponse } from '../model/types';

/**
 * What the order page hands to checkout when a customer reorders an expired order: the router
 * state `{ reorder }`. The writer and the reader live together here, so the key and its shape
 * cannot drift apart.
 */
export function reorderHandoffState(plan: ReorderResponse): { reorder: ReorderResponse } {
  return { reorder: plan };
}

/**
 * Reads the router state written by `reorderHandoffState`. Checked with the shared schema, so
 * anything else in the state (or none) is simply not a reorder.
 */
export function readReorderHandoff(state: unknown): ReorderResponse | null {
  if (typeof state !== 'object' || state === null || !('reorder' in state)) return null;
  const parsed = reorderResponseSchema.safeParse((state as { reorder: unknown }).reorder);
  return parsed.success ? parsed.data : null;
}
