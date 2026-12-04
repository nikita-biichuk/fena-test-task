import { useRef } from 'react';
import { isApiError } from '@/shared/api';

/**
 * The `Idempotency-Key` of a request that must not run twice. `key(fingerprint)` gives a fresh
 * random key, and the same one again while the request is unchanged (same fingerprint) and no
 * answer came, so pressing the button after a dropped connection retries the same request.
 * `settle(error)` drops the key unless the network dropped (`NETWORK_ERROR`): once the server
 * answered, the next press is a new request.
 */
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
