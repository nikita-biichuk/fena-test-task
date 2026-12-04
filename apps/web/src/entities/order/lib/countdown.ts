/**
 * Milliseconds left before `expiresAt`, by the server's clock. `serverTime` is the server's time
 * when the order was read, `receivedAt` the browser's time at that moment, so the browser clock
 * being wrong cancels out. Never below zero.
 */
export function remainingMs(
  expiresAt: string,
  serverTime: string,
  receivedAt: number,
  now: number,
): number {
  const offset = Date.parse(serverTime) - receivedAt;
  return Math.max(0, Date.parse(expiresAt) - (now + offset));
}

/** `mm:ss`, such as `09:41`. Rounds up, so the last second still reads `00:01`. */
export function formatCountdown(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** A short, readable order number: the first 8 characters of its ID. */
export function orderReference(orderId: string): string {
  return orderId.slice(0, 8).toUpperCase();
}
