import { useRef } from 'react';
import { isApiError } from '@/shared/api';

/**
 * A fresh random key, and the same one again while the request is unchanged and no answer came, so
 * pressing the button after a dropped connection retries the same request. `settle(error)` drops
 * the key unless the network dropped (`NETWORK_ERROR`).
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
