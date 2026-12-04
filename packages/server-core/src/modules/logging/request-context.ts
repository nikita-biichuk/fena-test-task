import { AsyncLocalStorage } from 'node:async_hooks';

interface RequestContextStore {
  requestId: string;
}

const storage = new AsyncLocalStorage<RequestContextStore>();

/**
 * The request ID of the work running right now, kept in AsyncLocalStorage. An HTTP request
 * and a job started from it share one ID, so their log lines and audit rows can be joined.
 */
export class RequestContext {
  /** Runs `fn` with the given request ID visible to everything it calls, including async work. */
  static run<T>(requestId: string, fn: () => T): T {
    return storage.run({ requestId }, fn);
  }

  /** The request ID of the current work, or undefined outside a request or job. */
  static requestId(): string | undefined {
    return storage.getStore()?.requestId;
  }
}
