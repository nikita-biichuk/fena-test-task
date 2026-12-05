import { useEffect, useState } from 'react';
import { remainingMs } from './countdown';

/** Counts down to a deadline. */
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
