import { useRef } from 'react';
import { isApiError } from '@/shared/api';

/** An Idempotency-Key reused until an answer comes. */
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
      if (!isApiError(error, 'NETWORK_ERROR')) pending.current = null;
    },
  };
}
