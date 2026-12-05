/**
 * Waits for `promise`, but rejects with `message` after `ms` milliseconds. Without it a call on a
 * dependency that is down (a Redis client queues commands) would wait forever. The timer is
 * cleared either way, and a promise that loses the race is not cancelled.
 */
export async function withTimeout<T>(
  promise: PromiseLike<T>,
  ms: number,
  message: string,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
