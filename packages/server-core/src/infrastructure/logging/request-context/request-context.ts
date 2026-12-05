import { AsyncLocalStorage } from 'node:async_hooks';

interface RequestContextStore {
  requestId: string;
}

const storage = new AsyncLocalStorage<RequestContextStore>();

/** Carries one request ID from an HTTP request to the jobs it starts, to join logs and audit. */
export class RequestContext {
  static run<T>(requestId: string, fn: () => T): T {
    return storage.run({ requestId }, fn);
  }

  static requestId(): string | undefined {
    return storage.getStore()?.requestId;
  }
}
