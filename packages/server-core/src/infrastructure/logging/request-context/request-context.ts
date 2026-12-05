import { AsyncLocalStorage } from 'node:async_hooks';

interface RequestContextStore {
  requestId: string;
}

const storage = new AsyncLocalStorage<RequestContextStore>();

/**
 * An HTTP request and a job started from it share one ID, so their log lines and audit rows can be
 * joined.
 */
export class RequestContext {
  static run<T>(requestId: string, fn: () => T): T {
    return storage.run({ requestId }, fn);
  }

  static requestId(): string | undefined {
    return storage.getStore()?.requestId;
  }
}
