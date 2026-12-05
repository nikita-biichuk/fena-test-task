/**
 * `receivedAt` is the browser's time when `serverTime` was read, so a wrong browser clock cancels
 * out. Never below zero.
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

/** Rounds up, so the last second still reads `00:01`. */
export function formatCountdown(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
