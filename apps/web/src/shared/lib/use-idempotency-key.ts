import { useRef } from 'react';
import { isApiError } from '@/shared/api';

/** An Idempotency-Key reused until a final answer comes. */
export function useIdempotencyKey() {
  const pending = useRef<{ fingerprint: string; key: string } | null>(null);

  return {
    key(fingerprint = ''): string {
      if (pending.current?.fingerprint !== fingerprint) {
        pending.current = { fingerprint, key: crypto.randomUUID() };
      }
      return pending.current.key;
    },
    settle(error: unknown): void {
      // The first try may still succeed after a lost answer or a 409 "in progress", so the next
      // press must carry the same key to replay it instead of placing a second order, payment or refund.
      if (isApiError(error, 'NETWORK_ERROR') || isApiError(error, 'REQUEST_IN_PROGRESS')) return;
      pending.current = null;
    },
  };
}
