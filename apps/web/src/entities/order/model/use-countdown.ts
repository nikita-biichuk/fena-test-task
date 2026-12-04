import { useEffect, useState } from 'react';
import { remainingMs } from '../lib/countdown';

/**
 * Milliseconds until an order expires, ticking every second. It follows the server's clock: pass
 * the order's `expiresAt` and the `serverTime` it came with, and the browser time that answer
 * arrived (`dataUpdatedAt` of the query), so a wrong browser clock cannot skew it.
 */
export function useCountdown(
  order: { expiresAt: string; serverTime: string } | undefined,
  receivedAt: number,
): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!order) return null;
  return remainingMs(order.expiresAt, order.serverTime, receivedAt, Math.max(now, receivedAt));
}
