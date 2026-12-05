import { setTimeout as sleep } from 'node:timers/promises';

/** The duration then does not depend on what the work did. */
export async function atLeast<T>(minMs: number, work: () => Promise<T>): Promise<T> {
  const startedAt = performance.now();
  const result = await work();
  const remaining = minMs - (performance.now() - startedAt);
  if (remaining > 0) await sleep(remaining);
  return result;
}
